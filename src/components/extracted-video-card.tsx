import {
  BookmarkPlus,
  Check,
  Download,
  ExternalLink,
  Film,
  LoaderCircle,
  Music,
  Play,
  Volume2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { formatDuration, formatSize, type ExtractedFormat, type ExtractedVideo } from "@/lib/video";

type Props = {
  video: ExtractedVideo;
  savingToHistory: boolean;
  savedToHistory: boolean;
  onSaveToHistory: (format: ExtractedFormat) => void;
};

export function ExtractedVideoCard({
  video,
  savingToHistory,
  savedToHistory,
  onSaveToHistory,
}: Props) {
  const [selectedId, setSelectedId] = useState(video.formats[0]?.id ?? "");
  const [showPlayer, setShowPlayer] = useState(false);

  const selected = video.formats.find((f) => f.id === selectedId) ?? video.formats[0];
  const durationLabel = formatDuration(video.duration);

  function triggerDownload(format: ExtractedFormat) {
    const link = document.createElement("a");
    link.href = format.downloadUrl;
    link.rel = "noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast.success(`Descargando ${format.label}…`);
  }

  return (
    <div className="extracted-result" aria-live="polite">
      <div className="extracted-main">
        <div className="extracted-media">
          {showPlayer && video.previewUrl ? (
            <video
              controls
              autoPlay
              playsInline
              src={video.previewUrl}
              poster={video.thumbnail ?? undefined}
              aria-label={`Vista previa de ${video.title}`}
            />
          ) : (
            <div className="extracted-thumb-wrap">
              {video.thumbnail ? (
                <img src={video.thumbnail} alt={video.title} loading="lazy" />
              ) : (
                <div className="extracted-thumb-fallback">
                  <Film size={32} />
                </div>
              )}
              <span className={`platform-pill ${video.platform.toLowerCase()}`}>
                {video.platform}
              </span>
              {durationLabel && <span className="duration-pill">{durationLabel}</span>}
              {video.previewUrl && (
                <button
                  type="button"
                  className="preview-play-btn"
                  onClick={() => setShowPlayer(true)}
                  aria-label="Reproducir vista previa"
                >
                  <Play size={18} fill="currentColor" />
                  <span>Vista previa</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="extracted-info">
          <div className="extracted-header">
            <span className="status">
              <span />
              Listo para descargar
            </span>
            <h3>{video.title}</h3>
            <div className="extracted-meta">
              {video.uploader && <span>{video.uploader}</span>}
              <a href={video.webpageUrl} target="_blank" rel="noreferrer" className="source-link">
                Abrir origen <ExternalLink size={12} />
              </a>
            </div>
          </div>

          {selected && (
            <div className="savefrom-bar">
              <div className="quality-select-wrap">
                <label className="sr-only" htmlFor="quality-select">
                  Calidad del video
                </label>
                <select
                  id="quality-select"
                  className="quality-select"
                  value={selected.id}
                  onChange={(e) => setSelectedId(e.target.value)}
                >
                  {video.formats.map((fmt) => (
                    <option key={fmt.id} value={fmt.id}>
                      {fmt.label}
                      {fmt.filesize ? ` · ${formatSize(fmt.filesize)}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="primary-button download-now-button"
                onClick={() => triggerDownload(selected)}
              >
                <Download size={17} />
                Descargar {selected.ext.toUpperCase()}
              </button>
            </div>
          )}

          {selected && !selected.audioOnly && (
            <div className="extracted-secondary-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={savingToHistory || savedToHistory}
                onClick={() => onSaveToHistory(selected)}
              >
                {savingToHistory ? (
                  <>
                    <LoaderCircle size={15} className="spin" />
                    Guardando en historial…
                  </>
                ) : savedToHistory ? (
                  <>
                    <Check size={15} />
                    Guardado en tu historial
                  </>
                ) : (
                  <>
                    <BookmarkPlus size={15} />
                    Guardar copia en mi historial (máx. 20 MB)
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="formats-panel">
        <div className="formats-panel-header">
          <span>Todas las calidades disponibles</span>
          <small>{video.formats.length} opciones encontradas</small>
        </div>
        <div className="formats-list">
          {video.formats.map((fmt) => (
            <div
              key={fmt.id}
              className={fmt.id === selected?.id ? "format-row active" : "format-row"}
            >
              <div className="format-label-cell">
                <span className="format-icon">
                  {fmt.audioOnly ? <Music size={15} /> : <Film size={15} />}
                </span>
                <div>
                  <strong>{fmt.label}</strong>
                  <small>
                    {fmt.audioOnly ? "Solo audio" : fmt.hasAudio ? "Video + audio" : "Solo video"}
                    {fmt.filesize ? ` · ~${formatSize(fmt.filesize)}` : ""}
                  </small>
                </div>
              </div>
              <div className="format-badges">
                <span
                  className={
                    fmt.quality === "Full HD" || fmt.quality === "HD"
                      ? "quality-badge hd"
                      : fmt.audioOnly
                        ? "quality-badge audio"
                        : "quality-badge sd"
                  }
                >
                  {fmt.quality}
                </span>
                {fmt.hasAudio && !fmt.audioOnly && (
                  <span className="audio-dot" title="Incluye audio">
                    <Volume2 size={13} />
                  </span>
                )}
              </div>
              <button
                type="button"
                className="format-download-btn"
                onClick={() => triggerDownload(fmt)}
              >
                <Download size={14} />
                Descargar
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
