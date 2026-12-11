from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import ipaddress
import json
import logging
import os
import re
import secrets
import shutil
import tempfile
import time
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlparse

import httpx
import yt_dlp
from fastapi import FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("videoflow-extractor")

API_KEY = os.getenv("EXTRACTOR_API_KEY", "").strip()
SIGNING_SECRET = (
    os.getenv("EXTRACTOR_SIGNING_SECRET", "").strip()
    or API_KEY
    or secrets.token_hex(32)
)
PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "").strip().rstrip("/")
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", "*").split(",")
    if origin.strip()
]
MAX_DOWNLOAD_MB = max(10, min(int(os.getenv("MAX_DOWNLOAD_MB", "250")), 1024))
MAX_DOWNLOAD_BYTES = MAX_DOWNLOAD_MB * 1024 * 1024
TOKEN_TTL_SECONDS = max(60, min(int(os.getenv("TOKEN_TTL_SECONDS", "900")), 3600))
HAS_FFMPEG = shutil.which("ffmpeg") is not None

SUPPORTED_DOMAINS: dict[str, tuple[str, ...]] = {
    "Facebook": ("facebook.com", "fb.watch", "fb.com"),
    "Instagram": ("instagram.com", "instagr.am"),
    "TikTok": ("tiktok.com",),
    "YouTube": ("youtube.com", "youtu.be"),
}

app = FastAPI(
    title="VideoFlow Extractor",
    version="1.0.0",
    description="Microservicio de extracción de videos públicos con yt-dlp para VideoFlow.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS if ALLOWED_ORIGINS else ["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "Content-Length"],
)


class ExtractRequest(BaseModel):
    url: str = Field(..., min_length=8, max_length=2048)


class ExtractedFormat(BaseModel):
    id: str
    label: str
    ext: str
    quality: str
    resolution: str | None = None
    filesize: int | None = None
    hasAudio: bool = True
    audioOnly: bool = False
    downloadUrl: str


class ExtractResponse(BaseModel):
    platform: str
    title: str
    uploader: str | None = None
    duration: int | None = None
    thumbnail: str | None = None
    webpageUrl: str
    previewUrl: str | None = None
    formats: list[ExtractedFormat]


def detect_supported_platform(raw_url: str) -> tuple[str, str]:
    cleaned = raw_url.strip()
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Introduce un enlace válido que empiece por https://.")
    if parsed.username or parsed.password:
        raise ValueError("No se admiten enlaces con credenciales.")
    host = (parsed.hostname or "").lower().rstrip(".")
    if not host:
        raise ValueError("El enlace no contiene un dominio válido.")

    # Reject raw IP addresses / localhost to prevent SSRF
    if host == "localhost" or host.endswith(".local") or host.endswith(".internal"):
        raise ValueError("No se admiten direcciones locales o privadas.")
    try:
        ipaddress.ip_address(host)
        raise ValueError("No se admiten direcciones IP directas.")
    except ValueError as err:
        if "direcciones IP" in str(err):
            raise

    bare_host = host[4:] if host.startswith("www.") else host
    for platform, domains in SUPPORTED_DOMAINS.items():
        for domain in domains:
            if bare_host == domain or bare_host.endswith(f".{domain}"):
                return platform, cleaned

    raise ValueError(
        "Plataforma no compatible con el extractor. Usa enlaces de Facebook, Instagram, TikTok o YouTube."
    )


def sanitize_filename(title: str, suffix: str, ext: str) -> str:
    safe_title = re.sub(r"[^\w\s.-]", "", title, flags=re.UNICODE).strip()
    safe_title = re.sub(r"\s+", " ", safe_title)[:80].strip(" ._-")
    if not safe_title:
        safe_title = "video"
    safe_suffix = re.sub(r"[^a-zA-Z0-9_-]", "", suffix)[:24]
    safe_ext = re.sub(r"[^a-zA-Z0-9]", "", ext.lower())[:6] or "mp4"
    name = f"{safe_title}_{safe_suffix}" if safe_suffix else safe_title
    return f"{name}.{safe_ext}"


def create_signed_token(payload: dict[str, Any], ttl: int = TOKEN_TTL_SECONDS) -> str:
    body = dict(payload)
    body["exp"] = int(time.time()) + ttl
    raw = json.dumps(body, separators=(",", ":"), sort_keys=True).encode("utf-8")
    encoded = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = hmac.new(SIGNING_SECRET.encode("utf-8"), encoded.encode("ascii"), hashlib.sha256).digest()
    encoded_sig = base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")
    return f"{encoded}.{encoded_sig}"


def verify_signed_token(token: str, expected_kind: str) -> dict[str, Any]:
    parts = token.split(".")
    if len(parts) != 2:
        raise HTTPException(status_code=400, detail="Token de descarga inválido.")
    encoded, provided_sig = parts
    expected_sig_bytes = hmac.new(
        SIGNING_SECRET.encode("utf-8"), encoded.encode("ascii"), hashlib.sha256
    ).digest()
    expected_sig = base64.urlsafe_b64encode(expected_sig_bytes).decode("ascii").rstrip("=")
    if not hmac.compare_digest(provided_sig, expected_sig):
        raise HTTPException(status_code=403, detail="Firma de descarga no válida.")

    padding = "=" * (-len(encoded) % 4)
    try:
        payload = json.loads(base64.urlsafe_b64decode(encoded + padding).decode("utf-8"))
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Token corrupto.") from exc

    if payload.get("kind") != expected_kind:
        raise HTTPException(status_code=403, detail="Tipo de token no permitido.")
    if int(payload.get("exp", 0)) < int(time.time()):
        raise HTTPException(status_code=410, detail="El enlace de descarga caducó. Analiza el video nuevamente.")
    return payload


def check_api_key(x_api_key: str | None, authorization: str | None) -> None:
    if not API_KEY:
        return
    token = x_api_key or ""
    if not token and authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    if not token or not hmac.compare_digest(token, API_KEY):
        raise HTTPException(status_code=401, detail="Clave de acceso del extractor inválida o ausente.")


def resolve_base_url(request: Request) -> str:
    if PUBLIC_BASE_URL:
        return PUBLIC_BASE_URL
    forwarded_proto = request.headers.get("x-forwarded-proto")
    forwarded_host = request.headers.get("x-forwarded-host")
    if forwarded_proto and forwarded_host:
        return f"{forwarded_proto.split(',')[0].strip()}://{forwarded_host.split(',')[0].strip()}".rstrip("/")
    return str(request.base_url).rstrip("/")


def estimate_filesize(fmt: dict[str, Any], duration: float | None) -> int | None:
    size = fmt.get("filesize") or fmt.get("filesize_approx")
    if isinstance(size, (int, float)) and size > 0:
        return int(size)
    tbr = fmt.get("tbr")
    if isinstance(tbr, (int, float)) and tbr > 0 and duration and duration > 0:
        return int((tbr * 1000 / 8) * duration)
    return None


def normalize_formats(info: dict[str, Any], source_url: str, base_url: str) -> tuple[list[ExtractedFormat], str | None]:
    raw_formats: list[dict[str, Any]] = info.get("formats") or []
    title = str(info.get("title") or "video")
    duration = info.get("duration") if isinstance(info.get("duration"), (int, float)) else None

    progressive_mp4: list[dict[str, Any]] = []
    video_only: list[dict[str, Any]] = []
    audio_only_list: list[dict[str, Any]] = []

    for fmt in raw_formats:
        if not fmt.get("format_id"):
            continue
        protocol = str(fmt.get("protocol") or "")
        if protocol in ("mhtml", "storyboard"):
            continue
        vcodec = fmt.get("vcodec") or "none"
        acodec = fmt.get("acodec") or "none"
        ext = str(fmt.get("ext") or "mp4").lower()

        if vcodec != "none" and acodec != "none":
            progressive_mp4.append(fmt)
        elif vcodec != "none" and acodec == "none":
            video_only.append(fmt)
        elif vcodec == "none" and acodec != "none":
            audio_only_list.append(fmt)

    best_audio = max(
        audio_only_list,
        key=lambda f: (1 if f.get("ext") == "m4a" else 0, float(f.get("abr") or f.get("tbr") or 0)),
        default=None,
    )
    best_audio_size = estimate_filesize(best_audio, duration) if best_audio else None

    selected_by_height: dict[int, dict[str, Any]] = {}

    # 1. Prefer progressive streams per resolution
    for fmt in progressive_mp4:
        height = int(fmt.get("height") or 0)
        if height <= 0:
            fmt_id_lower = str(fmt.get("format_id") or "").lower()
            height = 720 if "hd" in fmt_id_lower else 360
        ext = str(fmt.get("ext") or "mp4").lower()
        score = (1 if ext == "mp4" else 0, float(fmt.get("tbr") or 0))
        existing = selected_by_height.get(height)
        if not existing or score > existing["score"]:
            selected_by_height[height] = {
                "score": score,
                "height": height,
                "selector": str(fmt["format_id"]),
                "ext": "mp4" if ext == "mp4" or HAS_FFMPEG else ext,
                "filesize": estimate_filesize(fmt, duration),
                "hasAudio": True,
                "progressive": True,
            }

    # 2. Add higher-quality adaptive DASH streams merged with ffmpeg
    if HAS_FFMPEG and best_audio:
        for fmt in video_only:
            height = int(fmt.get("height") or 0)
            if height <= 0 or height > 2160:
                continue
            if height in selected_by_height and selected_by_height[height]["progressive"]:
                continue
            ext = str(fmt.get("ext") or "mp4").lower()
            score = (1 if ext == "mp4" else 0, float(fmt.get("tbr") or 0))
            existing = selected_by_height.get(height)
            if not existing or score > existing["score"]:
                v_size = estimate_filesize(fmt, duration)
                combined_size = (v_size + best_audio_size) if (v_size and best_audio_size) else v_size
                selected_by_height[height] = {
                    "score": score,
                    "height": height,
                    "selector": f"{fmt['format_id']}+{best_audio['format_id']}",
                    "ext": "mp4",
                    "filesize": combined_size,
                    "hasAudio": True,
                    "progressive": False,
                }

    # Keep common tiers cleanly ordered from highest to lowest
    sorted_heights = sorted(selected_by_height.keys(), reverse=True)
    # Deduplicate near-identical heights (e.g. 718p and 720p)
    deduped_items: list[dict[str, Any]] = []
    for h in sorted_heights:
        if any(abs(h - item["height"]) <= 24 for item in deduped_items):
            continue
        deduped_items.append(selected_by_height[h])
        if len(deduped_items) >= 5:
            break

    results: list[ExtractedFormat] = []
    preview_url: str | None = None

    for item in deduped_items:
        h = item["height"]
        quality_badge = "Full HD" if h >= 1080 else "HD" if h >= 720 else "SD"
        res_label = f"{h}p"
        label = f"MP4 {res_label} {quality_badge}".strip()
        filename = sanitize_filename(title, res_label, item["ext"])
        dl_token = create_signed_token(
            {
                "kind": "download",
                "url": source_url,
                "selector": item["selector"],
                "ext": item["ext"],
                "filename": filename,
                "audioOnly": False,
            }
        )
        results.append(
            ExtractedFormat(
                id=f"video-{h}p",
                label=label,
                ext=item["ext"],
                quality=quality_badge,
                resolution=res_label,
                filesize=item["filesize"],
                hasAudio=item["hasAudio"],
                audioOnly=False,
                downloadUrl=f"{base_url}/api/download?token={quote(dl_token)}",
            )
        )
        # Prefer a <=720p progressive format for fast inline preview
        if item["progressive"] and (preview_url is None or h <= 720):
            pv_token = create_signed_token(
                {
                    "kind": "preview",
                    "url": source_url,
                    "selector": item["selector"],
                    "ext": item["ext"],
                    "filename": filename,
                    "audioOnly": False,
                }
            )
            preview_url = f"{base_url}/api/preview?token={quote(pv_token)}"

    # Fallback if extractor returned a single direct format without list
    if not results:
        fallback_selector = "best[ext=mp4]/best"
        filename = sanitize_filename(title, "HD", "mp4")
        dl_token = create_signed_token(
            {
                "kind": "download",
                "url": source_url,
                "selector": fallback_selector,
                "ext": "mp4",
                "filename": filename,
                "audioOnly": False,
            }
        )
        results.append(
            ExtractedFormat(
                id="video-best",
                label="MP4 Mejor calidad",
                ext="mp4",
                quality="HD",
                resolution=None,
                filesize=estimate_filesize(info, duration),
                hasAudio=True,
                audioOnly=False,
                downloadUrl=f"{base_url}/api/download?token={quote(dl_token)}",
            )
        )
        pv_token = create_signed_token(
            {
                "kind": "preview",
                "url": source_url,
                "selector": fallback_selector,
                "ext": "mp4",
                "filename": filename,
                "audioOnly": False,
            }
        )
        preview_url = f"{base_url}/api/preview?token={quote(pv_token)}"

    # Audio-only option
    if best_audio:
        audio_ext = "mp3" if HAS_FFMPEG else str(best_audio.get("ext") or "m4a").lower()
        audio_filename = sanitize_filename(title, "audio", audio_ext)
        audio_token = create_signed_token(
            {
                "kind": "download",
                "url": source_url,
                "selector": str(best_audio["format_id"]),
                "ext": audio_ext,
                "filename": audio_filename,
                "audioOnly": True,
            }
        )
        results.append(
            ExtractedFormat(
                id=f"audio-{audio_ext}",
                label=f"Audio {audio_ext.upper()}",
                ext=audio_ext,
                quality="Audio",
                resolution="Solo audio",
                filesize=best_audio_size,
                hasAudio=True,
                audioOnly=True,
                downloadUrl=f"{base_url}/api/download?token={quote(audio_token)}",
            )
        )

    return results, preview_url


def translate_ytdlp_error(raw_error: str) -> str:
    lower = raw_error.lower()
    if "login" in lower or "sign in" in lower or "cookies" in lower or "logged-in" in lower:
        return "Este video requiere iniciar sesión o es privado. VideoFlow solo descarga videos públicos."
    if "private" in lower or "friends only" in lower:
        return "Este video es privado y no es accesible públicamente."
    if "drm" in lower or "protected" in lower:
        return "Este contenido está protegido con DRM y no se puede descargar."
    if "unavailable" in lower or "not available" in lower or "removed" in lower or "404" in lower:
        return "El video no está disponible o fue eliminado de la plataforma."
    if "geo" in lower or "country" in lower:
        return "Este video tiene restricción geográfica en la región del servidor."
    return "No se pudo extraer este video. Verifica que el enlace sea público y corresponda a un video válido."


def extract_metadata_sync(url: str) -> dict[str, Any]:
    ydl_opts: dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "skip_download": True,
        "socket_timeout": 20,
        "retries": 2,
    }
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=False)
        if not info:
            raise ValueError("No se encontraron metadatos para este enlace.")
        if "entries" in info and info["entries"]:
            first = next((entry for entry in info["entries"] if entry), None)
            if first:
                info = first
        return info


def download_media_sync(url: str, selector: str, ext: str, audio_only: bool, workdir: Path) -> Path:
    output_template = str(workdir / "media.%(ext)s")
    ydl_opts: dict[str, Any] = {
        "format": selector,
        "outtmpl": output_template,
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "max_filesize": MAX_DOWNLOAD_BYTES,
        "socket_timeout": 30,
        "retries": 2,
    }
    if audio_only and ext == "mp3" and HAS_FFMPEG:
        ydl_opts["postprocessors"] = [
            {
                "key": "FFmpegExtractAudio",
                "preferredcodec": "mp3",
                "preferredquality": "192",
            }
        ]
    elif not audio_only and HAS_FFMPEG:
        ydl_opts["merge_output_format"] = "mp4"

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        ydl.download([url])

    files = [p for p in workdir.iterdir() if p.is_file() and not p.name.endswith(".part")]
    if not files:
        raise RuntimeError("No se pudo generar el archivo multimedia.")
    result_file = max(files, key=lambda p: p.stat().st_size)
    if result_file.stat().st_size > MAX_DOWNLOAD_BYTES:
        raise ValueError(f"El archivo supera el límite máximo permitido de {MAX_DOWNLOAD_MB} MB.")
    return result_file


@app.get("/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "videoflow-extractor",
        "ffmpeg": HAS_FFMPEG,
        "yt_dlp_version": yt_dlp.version.__version__,
        "max_download_mb": MAX_DOWNLOAD_MB,
    }


@app.post("/api/extract", response_model=ExtractResponse)
async def extract_video(
    body: ExtractRequest,
    request: Request,
    x_api_key: str | None = Header(default=None, alias="X-API-Key"),
    authorization: str | None = Header(default=None, alias="Authorization"),
) -> ExtractResponse:
    check_api_key(x_api_key, authorization)

    try:
        platform, clean_url = detect_supported_platform(body.url)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err

    try:
        info = await asyncio.to_thread(extract_metadata_sync, clean_url)
    except yt_dlp.utils.DownloadError as err:
        logger.warning("yt-dlp extraction failed for %s: %s", platform, err)
        raise HTTPException(status_code=422, detail=translate_ytdlp_error(str(err))) from err
    except Exception as err:
        logger.exception("Unexpected extraction error")
        raise HTTPException(status_code=500, detail="Error interno al analizar el enlace.") from err

    base_url = resolve_base_url(request)
    formats, preview_url = normalize_formats(info, clean_url, base_url)

    raw_thumb = info.get("thumbnail")
    proxied_thumbnail: str | None = None
    if isinstance(raw_thumb, str) and raw_thumb.startswith("https://"):
        thumb_token = create_signed_token({"kind": "thumbnail", "url": raw_thumb})
        proxied_thumbnail = f"{base_url}/api/thumbnail?token={quote(thumb_token)}"

    duration = info.get("duration")
    return ExtractResponse(
        platform=platform,
        title=str(info.get("title") or f"Video de {platform}").strip()[:200],
        uploader=str(info.get("uploader") or info.get("channel") or "").strip()[:120] or None,
        duration=int(duration) if isinstance(duration, (int, float)) and duration > 0 else None,
        thumbnail=proxied_thumbnail,
        webpageUrl=str(info.get("webpage_url") or clean_url),
        previewUrl=preview_url,
        formats=formats,
    )


async def serve_media_token(token: str, expected_kind: str, inline: bool) -> FileResponse:
    payload = verify_signed_token(token, expected_kind)
    url = str(payload["url"])
    selector = str(payload["selector"])
    ext = str(payload.get("ext") or "mp4")
    filename = str(payload.get("filename") or f"video.{ext}")
    audio_only = bool(payload.get("audioOnly", False))

    # Re-validate URL against allowlist before running yt-dlp
    try:
        detect_supported_platform(url)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err

    workdir = Path(tempfile.mkdtemp(prefix="videoflow_"))
    try:
        file_path = await asyncio.to_thread(download_media_sync, url, selector, ext, audio_only, workdir)
    except ValueError as err:
        shutil.rmtree(workdir, ignore_errors=True)
        raise HTTPException(status_code=413, detail=str(err)) from err
    except yt_dlp.utils.DownloadError as err:
        shutil.rmtree(workdir, ignore_errors=True)
        raise HTTPException(status_code=422, detail=translate_ytdlp_error(str(err))) from err
    except Exception as err:
        shutil.rmtree(workdir, ignore_errors=True)
        logger.exception("Download failed")
        raise HTTPException(status_code=500, detail="No se pudo descargar el video en este momento.") from err

    actual_ext = file_path.suffix.lstrip(".").lower() or ext
    media_type = {
        "mp4": "video/mp4",
        "webm": "video/webm",
        "mov": "video/quicktime",
        "mp3": "audio/mpeg",
        "m4a": "audio/mp4",
    }.get(actual_ext, "application/octet-stream")

    final_name = filename if filename.lower().endswith(f".{actual_ext}") else f"{Path(filename).stem}.{actual_ext}"
    ascii_name = re.sub(r"[^a-zA-Z0-9._-]", "_", final_name)
    disposition = "inline" if inline else "attachment"

    return FileResponse(
        path=file_path,
        media_type=media_type,
        headers={
            "Content-Disposition": f'{disposition}; filename="{ascii_name}"; filename*=UTF-8\'\'{quote(final_name)}',
            "Cache-Control": "private, max-age=300",
        },
        background=BackgroundTask(shutil.rmtree, workdir, ignore_errors=True),
    )


@app.get("/api/download")
async def download_video(token: str = Query(..., min_length=16)) -> FileResponse:
    return await serve_media_token(token, expected_kind="download", inline=False)


@app.get("/api/preview")
async def preview_video(token: str = Query(..., min_length=16)) -> FileResponse:
    return await serve_media_token(token, expected_kind="preview", inline=True)


@app.get("/api/thumbnail")
async def proxy_thumbnail(token: str = Query(..., min_length=16)) -> Response:
    payload = verify_signed_token(token, expected_kind="thumbnail")
    thumb_url = str(payload.get("url") or "")
    parsed = urlparse(thumb_url)
    if parsed.scheme != "https" or not parsed.hostname:
        raise HTTPException(status_code=400, detail="Miniatura inválida.")

    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            resp = await client.get(thumb_url)
    except Exception as exc:
        raise HTTPException(status_code=502, detail="No se pudo cargar la miniatura.") from exc

    content_type = (resp.headers.get("content-type") or "").split(";")[0].strip().lower()
    if resp.status_code != 200 or not content_type.startswith("image/") or len(resp.content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=404, detail="Miniatura no disponible.")

    return Response(
        content=resp.content,
        media_type=content_type,
        headers={
            "Cache-Control": "public, max-age=3600",
            "Cross-Origin-Resource-Policy": "cross-origin",
        },
    )
