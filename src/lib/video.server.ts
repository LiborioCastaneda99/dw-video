import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import {
  identifyPlatform,
  isSocialPlatform,
  validateDirectUrl,
  validateExtractorBaseUrl,
  validateMedia,
  type ExtractedVideo,
} from "./video";

const extractedFormatSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(120),
  ext: z.string().min(1).max(12),
  quality: z.string().min(1).max(32),
  resolution: z.string().max(32).nullable(),
  filesize: z.number().int().positive().nullable(),
  hasAudio: z.boolean(),
  audioOnly: z.boolean(),
  downloadUrl: z.string().url(),
});

const extractedVideoSchema = z.object({
  platform: z.enum(["Facebook", "Instagram", "TikTok", "YouTube"]),
  title: z.string().min(1).max(240),
  uploader: z.string().max(160).nullable(),
  duration: z.number().int().positive().nullable(),
  thumbnail: z.string().url().nullable(),
  webpageUrl: z.string().url(),
  previewUrl: z.string().url().nullable(),
  formats: z.array(extractedFormatSchema).min(1),
});

function ensureSameExtractorOrigin(candidateUrl: string, extractorOrigin: string): string {
  const parsed = new URL(candidateUrl);
  if (parsed.origin !== extractorOrigin) {
    throw new Error("La respuesta del extractor contiene una URL fuera del origen configurado.");
  }
  return parsed.href;
}

function getExtractorConfig() {
  const rawBase = process.env["EXTRACTOR_API_URL"]?.trim() ?? "";
  if (!rawBase) {
    throw new Error(
      "EXTRACTOR_NOT_CONFIGURED: El microservicio yt-dlp aún no está conectado. Despliega la carpeta extractor/ (Railway, Render o Docker) y configura EXTRACTOR_API_URL y EXTRACTOR_API_KEY en los Secrets del proyecto.",
    );
  }
  const baseUrl = validateExtractorBaseUrl(rawBase);
  const apiKey = process.env["EXTRACTOR_API_KEY"]?.trim() ?? "";
  return { baseUrl, apiKey };
}

export async function extractSocialVideo(rawUrl: string): Promise<ExtractedVideo> {
  const platform = identifyPlatform(rawUrl);
  if (!isSocialPlatform(platform)) {
    throw new Error(
      "Este enlace no pertenece a Facebook, Instagram, TikTok ni YouTube. Usa la importación directa o sube tu archivo.",
    );
  }

  const { baseUrl, apiKey } = getExtractorConfig();
  const endpoint = `${baseUrl.href.replace(/\/+$/, "")}/api/extract`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (apiKey) {
    headers["X-API-Key"] = apiKey;
  }

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ url: rawUrl.trim() }),
      redirect: "error",
      signal: AbortSignal.timeout(45000),
    });
  } catch {
    throw new Error(
      "No se pudo conectar con el microservicio extractor. Verifica que esté encendido y que EXTRACTOR_API_URL sea accesible.",
    );
  }

  if (!response.ok) {
    let detail = "No se pudo analizar este video.";
    try {
      const errBody = (await response.json()) as { detail?: unknown };
      if (typeof errBody.detail === "string" && errBody.detail.trim()) {
        detail = errBody.detail.trim();
      }
    } catch {
      // Ignore invalid error JSON
    }
    throw new Error(detail);
  }

  const parsed = extractedVideoSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error("El microservicio extractor devolvió una respuesta con formato inesperado.");
  }

  const data = parsed.data;
  const origin = baseUrl.origin;

  return {
    ...data,
    thumbnail: data.thumbnail ? ensureSameExtractorOrigin(data.thumbnail, origin) : null,
    previewUrl: data.previewUrl ? ensureSameExtractorOrigin(data.previewUrl, origin) : null,
    formats: data.formats.map((fmt) => ({
      ...fmt,
      downloadUrl: ensureSameExtractorOrigin(fmt.downloadUrl, origin),
    })),
  };
}

export async function saveExtractedVideoToHistory(
  downloadUrl: string,
  title: string,
  platform: string,
  client: SupabaseClient<Database>,
  ownerId: string,
) {
  const { baseUrl } = getExtractorConfig();
  const parsedUrl = new URL(ensureSameExtractorOrigin(downloadUrl, baseUrl.origin));
  if (!parsedUrl.pathname.endsWith("/api/download")) {
    throw new Error("Enlace de descarga del extractor no válido.");
  }

  const response = await fetch(parsedUrl.href, {
    redirect: "error",
    signal: AbortSignal.timeout(60000),
    headers: { Accept: "video/mp4,video/webm,video/quicktime" },
  }).catch(() => {
    throw new Error(
      "No se pudo obtener el video desde el extractor para guardarlo en tu historial.",
    );
  });

  if (!response.ok || !response.body) {
    throw new Error(
      "El archivo ya no está disponible en el extractor. Analiza el enlace otra vez.",
    );
  }

  const mime = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
  const limit = 20 * 1024 * 1024;
  const declaredSize = Number(response.headers.get("content-length"));
  if (declaredSize > limit) {
    await response.body.cancel();
    throw new Error(
      "Para guardar en tu historial en la nube el límite es de 20 MB. Usa el botón de descarga directa para archivos más grandes.",
    );
  }
  if (!["video/mp4", "video/webm", "video/quicktime"].includes(mime)) {
    await response.body.cancel();
    throw new Error("Solo se pueden guardar en tu historial archivos de video MP4, WEBM o MOV.");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error(
        "El video supera los 20 MB permitidos para el historial en la nube. Descárgalo directamente a tu dispositivo.",
      );
    }
    chunks.push(new Uint8Array(value));
  }

  validateMedia(mime, size);
  const ext = mime === "video/webm" ? "webm" : mime === "video/quicktime" ? "mov" : "mp4";
  const cleanTitle =
    title
      .replace(/[^a-zA-Z0-9._\s-]/g, "")
      .trim()
      .slice(0, 100) || "video";
  const filename = cleanTitle.toLowerCase().endsWith(`.${ext}`)
    ? cleanTitle
    : `${cleanTitle}.${ext}`;
  const storageName = filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || `video.${ext}`;
  const path = `${ownerId}/${crypto.randomUUID()}/${storageName}`;
  const safePlatform = isSocialPlatform(platform) ? platform : "Enlace directo";

  const record = await client
    .from("videos")
    .insert({
      owner_id: ownerId,
      name: filename.slice(0, 180),
      platform: safePlatform,
      size,
      mime_type: mime,
      storage_path: path,
    })
    .select()
    .single();

  if (record.error) {
    throw new Error(
      "No se pudo guardar en tu historial. Comprueba el límite de 5 archivos de tu sesión.",
    );
  }

  const upload = await client.storage
    .from("videos")
    .upload(path, new Blob(chunks, { type: mime }), { contentType: mime });

  if (upload.error) {
    await client.from("videos").delete().eq("id", record.data.id);
    throw new Error("No se pudo almacenar el video en tu espacio privado.");
  }

  return record.data;
}

export async function importAuthorizedVideo(
  raw: string,
  client: SupabaseClient<Database>,
  ownerId: string,
) {
  const url = validateDirectUrl(raw);
  const response = await fetch(url.href, {
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    headers: { Accept: "video/mp4,video/webm,video/quicktime" },
  }).catch(() => {
    throw new Error(
      "La fuente no permite acceder al video o intenta redirigir. Sube el archivo autorizado desde tu dispositivo.",
    );
  });
  if (!response.ok || !response.body) throw new Error("La fuente no permite acceder al archivo.");
  const mime = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
  const limit = 20 * 1024 * 1024;
  const declaredSize = Number(response.headers.get("content-length"));
  if (declaredSize > limit) {
    await response.body.cancel();
    throw new Error(
      "La importación directa admite videos de hasta 20 MB. Sube el archivo desde tu dispositivo si pesa hasta 50 MB.",
    );
  }
  if (!["video/mp4", "video/webm", "video/quicktime"].includes(mime)) {
    await response.body.cancel();
    throw new Error("El enlace no apunta a un archivo MP4, WEBM o MOV.");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error("El archivo supera el límite de 20 MB para enlaces directos.");
    }
    chunks.push(new Uint8Array(value));
  }
  validateMedia(mime, size);
  const filename =
    decodeURIComponent(url.pathname.split("/").pop() ?? "video.mp4")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 120) || "video.mp4";
  const path = `${ownerId}/${crypto.randomUUID()}/${filename}`;
  const record = await client
    .from("videos")
    .insert({
      owner_id: ownerId,
      name: filename,
      platform: "Enlace directo",
      size,
      mime_type: mime,
      storage_path: path,
    })
    .select()
    .single();
  if (record.error) {
    throw new Error("No se pudo guardar el video. Comprueba el límite de 5 archivos de tu sesión.");
  }
  const upload = await client.storage
    .from("videos")
    .upload(path, new Blob(chunks, { type: mime }), { contentType: mime });
  if (upload.error) {
    await client.from("videos").delete().eq("id", record.data.id);
    throw new Error("No se pudo guardar el archivo autorizado.");
  }
  return record.data;
}
