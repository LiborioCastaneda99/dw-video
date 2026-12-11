# VideoFlow Extractor (`yt-dlp` + `ffmpeg`)

Microservicio de extracción para VideoFlow que permite analizar enlaces públicos de **Facebook** (Videos, Reels, Watch, `fb.watch`), **Instagram**, **TikTok** y **YouTube**, devolviendo miniatura, título, duración, calidades disponibles (Full HD / HD / SD / Audio) y enlaces temporales firmados de descarga directa.

## Cómo funciona la seguridad
- Solo acepta enlaces `http`/`https` de dominios permitidos (Facebook, Instagram, TikTok y YouTube). Bloquea IPs privadas y direcciones locales.
- Protege `POST /api/extract` con `EXTRACTOR_API_KEY` (la clave vive únicamente en el servidor de VideoFlow / Lovable Secrets, nunca en el navegador).
- Genera tokens HMAC-SHA256 con caducidad de 15 minutos para `/api/download`, `/api/preview` y `/api/thumbnail`.
- Solo extrae contenido público accesible; no elude inicios de sesión, videos privados ni DRM.

---

## Opción 1: Desplegar en Railway (recomendado, ~2 minutos)
1. Crea un proyecto nuevo en [Railway](https://railway.com) desde este repositorio de GitHub.
2. En **Settings → Source → Root Directory**, indica: `extractor`.
3. Railway detectará automáticamente `Dockerfile` y `railway.json`.
4. En **Variables**, agrega:
   - `EXTRACTOR_API_KEY`: una clave larga aleatoria (guárdala para el paso siguiente).
   - `ALLOWED_ORIGINS`: `*` (o el dominio de tu app, ej. `https://dw-video.lovable.app`).
5. Genera un dominio público en **Settings → Networking → Generate Domain** (ej. `https://videoflow-extractor-production.up.railway.app`).
6. Comprueba que `https://TU-DOMINIO/health` devuelve `{"status":"ok", ...}`.

## Opción 2: Desplegar en Render
1. Crea un **Web Service** en [Render](https://render.com) conectado a este repositorio.
2. Configura **Root Directory** = `extractor` y **Runtime** = `Docker` (o usa el Blueprint `extractor/render.yaml`).
3. Define `EXTRACTOR_API_KEY` en **Environment Variables** y copia la URL pública (`https://....onrender.com`).

## Opción 3: Ejecutar en local (Docker o Python)

### Con Docker
```bash
cd extractor
docker compose up --build
```

### Con Python (3.11+)
```bash
cd extractor
python -m venv .venv
# En Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# En macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app:app --reload --port 8000
```
*(Instala `ffmpeg` en tu sistema si quieres combinar audio y video en 1080p/HD y convertir a MP3).*

---

## Conectar con VideoFlow (Lovable Secrets o `.env` local)

Configura estas dos variables de entorno de servidor en **Lovable → Project Settings → Secrets** (o en tu `.env` local):

```env
EXTRACTOR_API_URL=https://tu-servicio-extractor.up.railway.app
EXTRACTOR_API_KEY=la-misma-clave-que-pusiste-en-el-microservicio
```

> Nunca uses el prefijo `VITE_` para `EXTRACTOR_API_KEY` ni `EXTRACTOR_API_URL`: deben quedarse exclusivamente del lado del servidor.
