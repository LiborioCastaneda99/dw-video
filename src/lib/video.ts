export const MAX_BYTES = 50 * 1024 * 1024;
export const MAX_FILES = 5;
export const VIDEO_MIMES = ["video/mp4", "video/webm", "video/quicktime"];
export const DIRECT_HOSTS = ["upload.wikimedia.org", "videos.pexels.com", "storage.googleapis.com"];
export const SOCIAL_PLATFORMS = ["Facebook", "Instagram", "TikTok", "YouTube"] as const;

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];
export type VideoPlatform = SocialPlatform | "Enlace directo";

export type ExtractedFormat = {
  id: string;
  label: string;
  ext: string;
  quality: string;
  resolution: string | null;
  filesize: number | null;
  hasAudio: boolean;
  audioOnly: boolean;
  downloadUrl: string;
};

export type ExtractedVideo = {
  platform: SocialPlatform;
  title: string;
  uploader: string | null;
  duration: number | null;
  thumbnail: string | null;
  webpageUrl: string;
  previewUrl: string | null;
  formats: ExtractedFormat[];
};

export function isSocialPlatform(platform: string): platform is SocialPlatform {
  return (SOCIAL_PLATFORMS as readonly string[]).includes(platform);
}

export function identifyPlatform(raw: string): VideoPlatform {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("Introduce un enlace válido, incluyendo https://.");
  }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Utiliza un enlace web sin credenciales.");
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const matches = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  if (matches("facebook.com") || matches("fb.watch") || matches("fb.com")) return "Facebook";
  if (matches("instagram.com") || matches("instagr.am")) return "Instagram";
  if (matches("tiktok.com")) return "TikTok";
  if (matches("youtube.com") || matches("youtu.be")) return "YouTube";
  return "Enlace directo";
}

export function validateDirectUrl(raw: string) {
  const url = new URL(raw);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    !DIRECT_HOSTS.includes(url.hostname)
  ) {
    throw new Error(
      "Por seguridad, solo se admiten enlaces HTTPS de upload.wikimedia.org, videos.pexels.com y storage.googleapis.com. Puedes subir el archivo desde tu dispositivo.",
    );
  }
  return url;
}

export function validateExtractorBaseUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("La URL del servicio extractor (EXTRACTOR_API_URL) no es válida.");
  }
  const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.username || url.password) {
    throw new Error("La URL del servicio extractor no debe incluir credenciales.");
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocal)) {
    throw new Error("EXTRACTOR_API_URL debe usar HTTPS (o http://localhost en desarrollo).");
  }
  return new URL(url.origin + url.pathname.replace(/\/+$/, ""));
}

export function validateMedia(type: string, size: number) {
  if (!VIDEO_MIMES.includes(type.split(";")[0]?.trim() ?? "")) {
    throw new Error("Formato no compatible. Utiliza un video MP4, WEBM o MOV.");
  }
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_BYTES) {
    throw new Error("El video debe pesar entre 1 byte y 50 MB.");
  }
}

export function formatSize(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatDuration(seconds: number | null | undefined) {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function metadata(title: string, description: string) {
  return {
    meta: [
      { title: `${title} · VideoFlow` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} · VideoFlow` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}

export type VideoRecord = {
  id: string;
  name: string;
  platform: string;
  size: number;
  mime_type: string;
  storage_path: string;
  status: string;
  created_at: string;
  owner_id: string;
};

export const demoVideos = [
  {
    id: "demo-1",
    name: "Un nuevo día, una nueva historia.mp4",
    platform: "Archivo propio",
    size: 12897484,
    created_at: "2026-12-11T12:30:00Z",
    status: "Disponible",
    scene: "sunset",
  },
  {
    id: "demo-2",
    name: "Ideas que merecen ser compartidas.webm",
    platform: "Enlace directo",
    size: 8400000,
    created_at: "2026-12-10T18:10:00Z",
    status: "Disponible",
    scene: "ocean",
  },
  {
    id: "demo-3",
    name: "Un momento para desconectar.mp4",
    platform: "Archivo propio",
    size: 24600000,
    created_at: "2026-12-10T10:00:00Z",
    status: "Disponible",
    scene: "mountain",
  },
];
