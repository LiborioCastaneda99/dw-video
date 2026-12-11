import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowRight,
  Check,
  CheckCheck,
  ChevronRight,
  CircleHelp,
  Clipboard,
  CloudUpload,
  Download,
  Globe,
  Link2,
  LoaderCircle,
  LockKeyhole,
  Play,
  Server,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ExtractedVideoCard } from "@/components/extracted-video-card";
import { Layout } from "@/components/layout";
import { VideoHistory } from "@/components/video-history";
import { guestSession, signedVideo, uploadVideo } from "@/lib/video-client";
import {
  formatSize,
  identifyPlatform,
  isSocialPlatform,
  metadata,
  type ExtractedFormat,
  type ExtractedVideo,
  type VideoRecord,
} from "@/lib/video";
import {
  extractSocialVideoFn,
  importDirectVideo,
  saveExtractedVideoFn,
} from "@/lib/video.functions";

export const Route = createFileRoute("/")({
  head: () =>
    metadata(
      "Descarga tus videos fácilmente",
      "Descarga videos públicos de Facebook, Instagram, TikTok y YouTube en HD o SD, o gestiona tus propios archivos desde una sola plataforma.",
    ),
  component: Index,
});

function Platform({ name }: { name: string }) {
  return (
    <span className="platform">
      <span className={`platform-icon ${name.toLowerCase()}`}>
        {name === "Facebook" ? (
          "f"
        ) : name === "Instagram" ? (
          <span className="instagram-glyph" />
        ) : name === "TikTok" ? (
          "♪"
        ) : name === "YouTube" ? (
          <Play size={15} fill="currentColor" />
        ) : (
          <Link2 size={15} />
        )}
      </span>
      {name}
    </span>
  );
}

function Index() {
  const [mode, setMode] = useState<"link" | "upload">("link");
  const [url, setUrl] = useState("");
  const [authorized, setAuthorized] = useState(true);
  const [platform, setPlatform] = useState("");
  const [message, setMessage] = useState("");
  const [needsExtractorSetup, setNeedsExtractorSetup] = useState(false);
  const [extracted, setExtracted] = useState<ExtractedVideo | null>(null);
  const [savedToHistory, setSavedToHistory] = useState(false);
  const [record, setRecord] = useState<VideoRecord | null>(null);
  const [preview, setPreview] = useState("");
  const [dragging, setDragging] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const importVideo = useServerFn(importDirectVideo);
  const extractSocial = useServerFn(extractSocialVideoFn);
  const saveExtracted = useServerFn(saveExtractedVideoFn);

  useEffect(() => setHydrated(true), []);

  const detectedLivePlatform = useMemo(() => {
    if (!url.trim()) return "";
    try {
      const detected = identifyPlatform(url);
      return isSocialPlatform(detected) ? detected : "";
    } catch {
      return "";
    }
  }, [url]);

  const processing = useMutation({
    mutationFn: async (file: File | null) => {
      setMessage("");
      setNeedsExtractorSetup(false);
      setExtracted(null);
      setSavedToHistory(false);
      setRecord(null);
      setPreview("");

      if (file) {
        const video = await uploadVideo(file);
        setPlatform("Archivo propio");
        setRecord(video);
        setPreview(await signedVideo(video));
        await queryClient.invalidateQueries({ queryKey: ["videos"] });
        toast.success("Video subido a tu espacio privado");
        return;
      }

      const source = identifyPlatform(url);
      setPlatform(source);

      if (!authorized) {
        throw new Error(
          "Confirma que el video es tuyo o que tienes autorización para descargarlo.",
        );
      }

      if (isSocialPlatform(source)) {
        const result = await extractSocial({ data: { url: url.trim(), authorized: true } });
        setExtracted(result);
        toast.success(`Video de ${result.platform} listo en ${result.formats.length} calidades`);
        return;
      }

      await guestSession();
      const video = await importVideo({ data: { url: url.trim(), authorized: true } });
      setRecord(video);
      setPreview(await signedVideo(video));
      await queryClient.invalidateQueries({ queryKey: ["videos"] });
      toast.success("Video autorizado disponible");
    },
    onError: (error) => {
      const text = error instanceof Error ? error.message : "No se pudo procesar el enlace.";
      if (text.includes("EXTRACTOR_NOT_CONFIGURED")) {
        setNeedsExtractorSetup(true);
        setMessage(
          "El microservicio extractor yt-dlp todavía no está conectado en este entorno. Despliega la carpeta extractor/ en Railway, Render o Docker y configura EXTRACTOR_API_URL y EXTRACTOR_API_KEY en los Secrets del proyecto.",
        );
        toast.info("Falta conectar el microservicio extractor (EXTRACTOR_API_URL)");
        return;
      }
      setMessage(text);
      toast.error(text);
    },
  });

  const savingHistory = useMutation({
    mutationFn: async (format: ExtractedFormat) => {
      if (!extracted) return;
      await guestSession();
      await saveExtracted({
        data: {
          downloadUrl: format.downloadUrl,
          title: extracted.title,
          platform: extracted.platform,
        },
      });
      setSavedToHistory(true);
      await queryClient.invalidateQueries({ queryKey: ["videos"] });
      toast.success("Copia guardada en tu historial privado");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "No se pudo guardar el video en tu historial.",
      );
    },
  });

  return (
    <Layout>
      <main>
        <section className="hero-section">
          <div className="hero-content">
            <span className="eyebrow">
              <span className="eyebrow-icon">
                <Sparkles size={13} />
              </span>{" "}
              MENOS PASOS. MÁS POSIBILIDADES.
            </span>
            <h1>
              Descarga tus videos
              <br />
              <span>fácilmente.</span>
            </h1>
            <p className="hero-subtitle">
              Pega un enlace de Facebook, Instagram, TikTok o YouTube y elige la calidad.
              <br />
              Descarga directa en HD, SD o audio, sin registro.
            </p>
            <div className="download-card">
              <div className="source-tabs" role="tablist" aria-label="Fuente del video">
                <button
                  role="tab"
                  aria-selected={mode === "link"}
                  className={mode === "link" ? "selected" : ""}
                  onClick={() => setMode("link")}
                >
                  <Link2 size={17} />
                  Pegar un enlace
                </button>
                <button
                  role="tab"
                  aria-selected={mode === "upload"}
                  className={mode === "upload" ? "selected" : ""}
                  onClick={() => setMode("upload")}
                >
                  <CloudUpload size={18} />
                  Subir mi video
                </button>
                <span className="card-secure">
                  <LockKeyhole size={13} />
                  100% privado
                </span>
              </div>
              <div className="download-card-body">
                {mode === "link" ? (
                  <>
                    <label className="input-label" htmlFor="video-url">
                      Un enlace es todo lo que necesitas
                    </label>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        processing.mutate(null);
                      }}
                    >
                      <div className="url-row">
                        <div className="url-input-wrap">
                          <Link2 size={20} />
                          <input
                            id="video-url"
                            type="text"
                            placeholder="Pega un enlace de Facebook, Instagram, TikTok o YouTube…"
                            maxLength={2048}
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                            disabled={processing.isPending}
                          />
                          {detectedLivePlatform && (
                            <span
                              className={`live-platform-tag ${detectedLivePlatform.toLowerCase()}`}
                            >
                              {detectedLivePlatform}
                            </span>
                          )}
                          {url ? (
                            <button
                              type="button"
                              className="icon-button"
                              aria-label="Limpiar enlace"
                              onClick={() => {
                                setUrl("");
                                setMessage("");
                                setPlatform("");
                                setExtracted(null);
                                setNeedsExtractorSetup(false);
                              }}
                            >
                              <X size={16} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="paste-button"
                              aria-label="Pegar desde el portapapeles"
                              onClick={async () => {
                                try {
                                  setUrl(await navigator.clipboard.readText());
                                } catch {
                                  toast.info(
                                    "Pega el enlace con Ctrl+V o mantén pulsado el campo.",
                                  );
                                }
                              }}
                            >
                              <Clipboard size={16} />
                              <span>Pegar</span>
                            </button>
                          )}
                        </div>
                        <button
                          type="submit"
                          className="primary-button analyze-button"
                          disabled={processing.isPending || !hydrated}
                        >
                          {processing.isPending ? (
                            <LoaderCircle size={18} className="spin" />
                          ) : (
                            <ArrowDown size={18} />
                          )}{" "}
                          {processing.isPending ? "Obteniendo video…" : "Descargar"}
                        </button>
                      </div>
                      <div className="link-hint">
                        <ShieldCheck size={14} />
                        <span>
                          Compatible con Facebook (Reels, Watch, fb.watch), Instagram, TikTok y
                          YouTube públicos.
                        </span>
                      </div>
                      <label className="authorization-check">
                        <input
                          type="checkbox"
                          checked={authorized}
                          onChange={(e) => setAuthorized(e.target.checked)}
                        />
                        Confirmo que el video es mío o tengo autorización para descargarlo.
                      </label>
                    </form>
                  </>
                ) : (
                  <>
                    <label className="input-label">Dale un nuevo hogar a tus videos</label>
                    <button
                      className={dragging ? "upload-zone dragging" : "upload-zone"}
                      disabled={processing.isPending}
                      onClick={() => inputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragging(false);
                        const file = e.dataTransfer.files[0];
                        if (file && !processing.isPending) processing.mutate(file);
                      }}
                    >
                      <CloudUpload size={30} />
                      <strong>
                        {processing.isPending
                          ? "Subiendo tu video…"
                          : "Arrastra tu video o elige un archivo"}
                      </strong>
                      <span>MP4, WEBM o MOV · Hasta 50 MB · 5 archivos por sesión</span>
                    </button>
                    <input
                      ref={inputRef}
                      className="sr-only"
                      tabIndex={-1}
                      type="file"
                      aria-label="Seleccionar video"
                      accept="video/mp4,video/webm,video/quicktime"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) processing.mutate(file);
                        e.target.value = "";
                      }}
                    />
                    <p className="upload-consent">
                      Al subir un archivo confirmas que es tuyo o que tienes permiso para
                      gestionarlo.
                    </p>
                  </>
                )}

                {message && (
                  <div
                    className={
                      needsExtractorSetup ? "analysis-message setup-notice" : "analysis-message"
                    }
                    role="status"
                  >
                    {needsExtractorSetup ? <Server size={20} /> : <ShieldCheck size={20} />}
                    <div>
                      {platform && (
                        <strong>
                          {platform} ·{" "}
                          {needsExtractorSetup
                            ? "Extractor pendiente de conexión"
                            : "Resultado del análisis"}
                        </strong>
                      )}
                      <p>{message}</p>
                      {needsExtractorSetup && (
                        <ol className="setup-steps">
                          <li>
                            Despliega la carpeta <code>extractor/</code> en Railway, Render o Docker
                            (incluye <code>yt-dlp</code> y <code>ffmpeg</code>).
                          </li>
                          <li>
                            Agrega <code>EXTRACTOR_API_URL</code> y <code>EXTRACTOR_API_KEY</code>{" "}
                            en los Secrets de tu proyecto (o en <code>.env</code> local).
                          </li>
                          <li>
                            Vuelve a pegar el enlace de {platform || "tu video"} para ver las
                            calidades HD/SD y descargarlo al instante.
                          </li>
                        </ol>
                      )}
                    </div>
                  </div>
                )}

                {extracted && (
                  <ExtractedVideoCard
                    video={extracted}
                    savingToHistory={savingHistory.isPending}
                    savedToHistory={savedToHistory}
                    onSaveToHistory={(fmt) => savingHistory.mutate(fmt)}
                  />
                )}

                {record && (
                  <div className="video-result">
                    <div className="result-heading">
                      <span className="status">
                        <span />
                        Recurso disponible
                      </span>
                      <strong>{record.name}</strong>
                      <small>
                        {formatSize(record.size)} · {record.mime_type}
                      </small>
                    </div>
                    {preview && (
                      <video
                        controls
                        src={preview}
                        preload="metadata"
                        aria-label="Vista previa de tu video"
                      />
                    )}
                    <button
                      className="primary-button"
                      onClick={async () => {
                        try {
                          const link = await signedVideo(record, true);
                          const a = document.createElement("a");
                          a.href = link;
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                          toast.success("Descarga iniciada");
                        } catch {
                          toast.error("El archivo no está disponible.");
                        }
                      }}
                    >
                      <Download size={17} />
                      Descargar video
                    </button>
                  </div>
                )}
              </div>
              <div className="download-card-bottom">
                <span>
                  <Check size={14} />
                  Descarga directa en HD, SD o audio
                </span>
                <Link to="/ayuda">
                  ¿Necesitas ayuda? <CircleHelp size={14} />
                </Link>
              </div>
            </div>
            <div className="platforms-label">TUS VIDEOS, VENGAN DE DONDE VENGAN</div>
            <div className="platforms">
              {["Facebook", "Instagram", "TikTok", "YouTube", "Enlaces directos"].map((name) => (
                <Platform key={name} name={name} />
              ))}
            </div>
            <p className="platform-notice">
              Solo videos públicos o propios con autorización. Sin descargas de contenido privado ni
              protegido por DRM.
            </p>
          </div>
          <span className="hero-spark spark-one">✧</span>
          <span className="hero-spark spark-two">+</span>
          <span className="hero-spark spark-three">✦</span>
        </section>

        <section className="benefits-section container">
          <div className="benefit">
            <div className="benefit-icon">
              <ShieldCheck />
            </div>
            <div>
              <h3>Tu privacidad, primero</h3>
              <p>
                Tus archivos son solo tuyos.
                <br />
                Sin compartir tus datos.
              </p>
            </div>
          </div>
          <div className="benefit">
            <div className="benefit-icon">
              <CheckCheck />
            </div>
            <div>
              <h3>Simple de principio a fin</h3>
              <p>
                Sin registro ni instalaciones.
                <br />
                Menos clics, más tiempo para ti.
              </p>
            </div>
          </div>
          <div className="benefit">
            <div className="benefit-icon">
              <Globe />
            </div>
            <div>
              <h3>En cualquier dispositivo</h3>
              <p>
                Desde tu móvil o tu ordenador.
                <br />
                Donde tú estés, VideoFlow también.
              </p>
            </div>
          </div>
        </section>

        <section className="how-section container">
          <div className="section-heading">
            <div>
              <span className="section-kicker">ASÍ DE SENCILLO</span>
              <h2>De enlace a video en tres pasos.</h2>
              <p>Sin instrucciones complicadas. Solo deja que fluya.</p>
            </div>
            <Link to="/como-funciona" className="text-link">
              Conoce cómo funciona <ArrowUpRightIcon />
            </Link>
          </div>
          <div className="steps">
            <div className="step">
              <span className="step-number">01</span>
              <div className="step-icon">
                <Clipboard size={24} />
              </div>
              <h3>Pega el enlace</h3>
              <p>
                Copia la URL del video o reel de Facebook,
                <br />
                Instagram, TikTok o YouTube y pégala arriba.
              </p>
            </div>
            <ChevronRight className="step-arrow" />
            <div className="step">
              <span className="step-number">02</span>
              <div className="step-icon">
                <Sparkles size={24} />
              </div>
              <h3>Elige la calidad</h3>
              <p>
                Obtén vista previa, miniatura y formatos
                <br />
                en Full HD, HD, SD o solo audio.
              </p>
            </div>
            <ChevronRight className="step-arrow" />
            <div className="step">
              <span className="step-number">03</span>
              <div className="step-icon">
                <Download size={24} />
              </div>
              <h3>Descarga al instante</h3>
              <p>
                Pulsa Descargar para guardarlo en tu dispositivo
                <br />o conserva una copia en tu historial privado.
              </p>
            </div>
          </div>
        </section>

        <section className="recent-section container">
          <div className="section-heading">
            <div>
              <h2>Tu actividad reciente</h2>
              <p>Un pequeño vistazo a tus últimos videos.</p>
            </div>
            <Link to="/historial" className="text-link">
              Ver todo el historial <ArrowRight size={16} />
            </Link>
          </div>
          <div className="history-card">
            <VideoHistory compact />
          </div>
        </section>

        <section className="responsibility container">
          <div className="responsibility-icon">
            <ShieldCheck size={27} />
          </div>
          <div>
            <h3>El buen contenido también merece un buen uso.</h3>
            <p>
              Descarga únicamente videos propios o para los que tengas autorización.
              <br />
              Respetamos a los creadores y las políticas de cada plataforma.
            </p>
          </div>
          <Link to="/ayuda" search={{ tema: "privacidad" }} className="text-link">
            Nuestro compromiso <ArrowRight size={16} />
          </Link>
        </section>
      </main>
    </Layout>
  );
}

function ArrowUpRightIcon() {
  return <ArrowRight size={16} className="diagonal-arrow" />;
}
