import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Clipboard, Download, ShieldCheck, Sparkles } from "lucide-react";
import { Layout } from "@/components/layout";
import { metadata } from "@/lib/video";

export const Route = createFileRoute("/como-funciona")({
  head: () =>
    metadata(
      "Cómo funciona",
      "Descubre cómo descargar videos públicos de Facebook, Instagram, TikTok y YouTube o gestionar archivos propios en VideoFlow.",
    ),
  component: How,
});

function How() {
  return (
    <Layout active="Cómo funciona">
      <main className="inner-page container">
        <span className="section-kicker">SIN COMPLICACIONES</span>
        <h1>Tu video. Tres pasos. Listo.</h1>
        <p className="page-subtitle">
          Una forma más sencilla y rápida de descargar y gestionar tus videos.
        </p>
        <div className="guide-grid">
          {[
            {
              Icon: Clipboard,
              title: "1. Pega tu enlace o sube un archivo",
              text: "Introduce un enlace público de Facebook (Videos, Reels, Watch, fb.watch), Instagram, TikTok o YouTube, o sube un MP4, WEBM o MOV propio.",
            },
            {
              Icon: Sparkles,
              title: "2. Extraemos las calidades disponibles",
              text: "Nuestro servidor extractor con yt-dlp y ffmpeg analiza el enlace y prepara las resoluciones disponibles (Full HD, HD, SD o solo audio) con miniatura y vista previa.",
            },
            {
              Icon: Download,
              title: "3. Descarga directa o guarda en tu historial",
              text: "Descarga el archivo directamente a tu dispositivo con un clic o guarda una copia privada (hasta 20 MB) en tu historial de VideoFlow.",
            },
          ].map(({ Icon, title, text }) => (
            <article className="guide-card" key={title}>
              <div className="benefit-icon">
                <Icon size={25} />
              </div>
              <h2>{title}</h2>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <div className="info-banner">
          <ShieldCheck size={22} />
          <div>
            <strong>Solo contenido público y autorizado</strong>
            <p>
              VideoFlow únicamente procesa videos públicos accesibles sin autenticación. Nunca
              eludimos inicios de sesión, privacidad de cuentas, captchas ni protección DRM.
            </p>
          </div>
        </div>
        <Link to="/" className="primary-button">
          Empezar ahora <ArrowRight size={17} />
        </Link>
      </main>
    </Layout>
  );
}
