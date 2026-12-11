# Dw Video

Implement exactly the screenshot and nothing else

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://dw-video.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/a2fcbb12-e0fb-4ece-aae4-5c0a3a9e35ff).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Video Extractor Microservice (`yt-dlp` + `ffmpeg`)

Social video downloads (Facebook, Instagram, TikTok, YouTube) use the self-hosted extraction microservice in [`extractor/`](./extractor/README.md), ready to deploy on **Railway**, **Render**, or **Docker**.

Configure these server-side environment variables (in Lovable Secrets or your local `.env`):

```env
EXTRACTOR_API_URL=https://your-extractor-service.up.railway.app
EXTRACTOR_API_KEY=your-shared-secret-key
```
