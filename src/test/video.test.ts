import { afterEach, describe, expect, it, vi } from "vitest";
import {
  formatDuration,
  identifyPlatform,
  isSocialPlatform,
  MAX_BYTES,
  validateDirectUrl,
  validateExtractorBaseUrl,
  validateMedia,
} from "../lib/video";
import { extractSocialVideo } from "../lib/video.server";

describe("VideoFlow: acceso autorizado y extracción", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env["EXTRACTOR_API_URL"];
    delete process.env["EXTRACTOR_API_KEY"];
  });

  it("rechaza enlaces mal formados", () => {
    expect(() => identifyPlatform("no es una URL")).toThrow();
  });

  it("detecta redes por dominio exacto o subdominio", () => {
    expect(identifyPlatform("https://m.youtube.com/watch?v=1")).toBe("YouTube");
    expect(identifyPlatform("https://youtu.be/dQw4w9WgXcQ")).toBe("YouTube");
    expect(identifyPlatform("https://www.facebook.com/reel/123456")).toBe("Facebook");
    expect(identifyPlatform("https://fb.watch/abc123/")).toBe("Facebook");
    expect(identifyPlatform("https://instagr.am/reel/abc")).toBe("Instagram");
    expect(identifyPlatform("https://vm.tiktok.com/ZM8abc/")).toBe("TikTok");
    expect(identifyPlatform("https://youtube.com.attacker.com/a")).toBe("Enlace directo");
    expect(isSocialPlatform("Facebook")).toBe(true);
    expect(isSocialPlatform("Enlace directo")).toBe(false);
  });

  it("bloquea direcciones privadas y hosts no autorizados", () => {
    for (const url of [
      "https://127.0.0.1/a.mp4",
      "http://169.254.169.254/a",
      "https://[::1]/a",
      "https://localhost/a",
      "https://upload.wikimedia.org.evil.com/a",
      "https://user:pass@upload.wikimedia.org/a",
      "https://upload.wikimedia.org:8080/a",
    ]) {
      expect(() => validateDirectUrl(url)).toThrow();
    }
  });

  it("admite HTTPS de las fuentes permitidas", () => {
    expect(validateDirectUrl("https://upload.wikimedia.org/a.mp4").hostname).toBe(
      "upload.wikimedia.org",
    );
  });

  it("valida la URL base del microservicio extractor", () => {
    expect(validateExtractorBaseUrl("https://extractor.example.com/").href).toBe(
      "https://extractor.example.com/",
    );
    expect(validateExtractorBaseUrl("http://localhost:8000").origin).toBe("http://localhost:8000");
    expect(() => validateExtractorBaseUrl("http://extractor.example.com")).toThrow();
    expect(() => validateExtractorBaseUrl("https://user:pass@extractor.example.com")).toThrow();
  });

  it("valida MIME real y tamaño", () => {
    expect(() => validateMedia("text/html", 100)).toThrow();
    expect(() => validateMedia("video/mp4", MAX_BYTES + 1)).toThrow();
    expect(() => validateMedia("video/webm", 0)).toThrow();
    expect(() => validateMedia("video/mp4", MAX_BYTES)).not.toThrow();
  });

  it("formatea duraciones correctamente", () => {
    expect(formatDuration(null)).toBe("");
    expect(formatDuration(45)).toBe("0:45");
    expect(formatDuration(125)).toBe("2:05");
    expect(formatDuration(3661)).toBe("1:01:01");
  });

  it("indica cuando falta configurar EXTRACTOR_API_URL", async () => {
    await expect(extractSocialVideo("https://www.facebook.com/reel/123")).rejects.toThrow(
      /EXTRACTOR_NOT_CONFIGURED/,
    );
  });

  it("extrae metadatos y calidades desde el extractor configurado y valida el origen", async () => {
    process.env["EXTRACTOR_API_URL"] = "https://extractor.example.com";
    process.env["EXTRACTOR_API_KEY"] = "secret-test";

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          platform: "Facebook",
          title: "Reel público de prueba",
          uploader: "Creador Demo",
          duration: 32,
          thumbnail: "https://extractor.example.com/api/thumbnail?token=abc",
          webpageUrl: "https://www.facebook.com/reel/123",
          previewUrl: "https://extractor.example.com/api/preview?token=def",
          formats: [
            {
              id: "video-720p",
              label: "MP4 720p HD",
              ext: "mp4",
              quality: "HD",
              resolution: "720p",
              filesize: 8400000,
              hasAudio: true,
              audioOnly: false,
              downloadUrl: "https://extractor.example.com/api/download?token=ghi",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const result = await extractSocialVideo("https://www.facebook.com/reel/123");
    expect(result.platform).toBe("Facebook");
    expect(result.formats[0]?.label).toBe("MP4 720p HD");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://extractor.example.com/api/extract",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ "X-API-Key": "secret-test" }),
      }),
    );
  });

  it("rechaza respuestas del extractor que redirigen descargas a otro origen", async () => {
    process.env["EXTRACTOR_API_URL"] = "https://extractor.example.com";

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          platform: "Facebook",
          title: "Video sospechoso",
          uploader: null,
          duration: null,
          thumbnail: null,
          webpageUrl: "https://www.facebook.com/reel/123",
          previewUrl: null,
          formats: [
            {
              id: "video-720p",
              label: "MP4 720p HD",
              ext: "mp4",
              quality: "HD",
              resolution: "720p",
              filesize: null,
              hasAudio: true,
              audioOnly: false,
              downloadUrl: "https://evil.example.net/payload.mp4",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(extractSocialVideo("https://www.facebook.com/reel/123")).rejects.toThrow(
      /origen configurado/,
    );
  });
});
