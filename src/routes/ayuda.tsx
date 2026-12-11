import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CircleHelp, ShieldCheck } from "lucide-react";
import { Layout } from "@/components/layout";
import { metadata } from "@/lib/video";

export const Route = createFileRoute("/ayuda")({
  validateSearch: (s: Record<string, unknown>): { tema?: string } =>
    typeof s["tema"] === "string" ? { tema: s["tema"] } : {},
  head: () =>
    metadata(
      "Centro de ayuda",
      "Resuelve tus dudas sobre descargas de Facebook, Instagram, TikTok y YouTube, calidades HD/SD y uso responsable en VideoFlow.",
    ),
  component: Help,
});

const questions = [
  [
    "¿Puedo descargar videos de Facebook, Instagram, TikTok y YouTube?",
    "Sí. Cuando el microservicio extractor con yt-dlp y ffmpeg está conectado, VideoFlow analiza enlaces públicos de Facebook (Reels, Watch, fb.watch y publicaciones), Instagram, TikTok y YouTube, mostrando miniatura, vista previa y opciones de descarga en Full HD, HD, SD o solo audio.",
  ],
  [
    "¿Por qué no puedo descargar un video privado o que pide iniciar sesión?",
    "Por seguridad y respeto a la privacidad, VideoFlow solo procesa enlaces públicos accesibles sin credenciales. No eludimos inicios de sesión, cuentas privadas ni contenido protegido con DRM.",
  ],
  [
    "¿Qué enlaces directos se aceptan sin el extractor?",
    "Para importación directa a tu nube aceptamos HTTPS de upload.wikimedia.org, videos.pexels.com y storage.googleapis.com, sin redirecciones ni credenciales, hasta 20 MB en MP4, WEBM o MOV.",
  ],
  [
    "¿Cuáles son los límites de tamaño y almacenamiento?",
    "La descarga directa desde el extractor admite archivos de hasta 250 MB (configurable en tu servidor). En tu historial privado en la nube puedes guardar hasta 5 videos (hasta 50 MB si los subes desde tu dispositivo, o hasta 20 MB si guardas una copia desde un enlace).",
  ],
  [
    "¿Necesito una cuenta?",
    "No. Puedes analizar y descargar videos directamente sin cuenta. Si guardas videos en tu historial privado, se crea automáticamente una sesión de invitado en tu navegador.",
  ],
  [
    "¿Cómo elimino mis videos del historial?",
    "Abre Historial y utiliza el botón de eliminar junto al archivo. Se elimina tanto el video guardado como su registro. Los ejemplos no son archivos reales.",
  ],
];

function Help() {
  const { tema } = Route.useSearch();
  return (
    <Layout active="Ayuda">
      <main className="inner-page container help-page">
        <span className="section-kicker">ESTAMOS PARA AYUDARTE</span>
        <h1>Un poco de ayuda, mucho más fácil.</h1>
        <p className="page-subtitle">Todo lo que necesitas saber para que tus videos fluyan.</p>
        <div className="faq-list">
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <CircleHelp size={18} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
        <section className="privacy-panel" id="privacidad">
          <ShieldCheck size={28} />
          <h2>Privacidad y uso responsable</h2>
          <p>
            {tema === "privacidad"
              ? "Nuestro compromiso contigo y con los creadores."
              : "Tus videos son tuyos. Tus permisos también importan."}
          </p>
          <p>
            Los archivos guardados son privados y las descargas usan enlaces temporales firmados. No
            vendemos ni publicamos tu contenido. No descargues materiales ajenos sin autorización;
            respeta derechos de autor, licencias y condiciones de cada plataforma.
          </p>
        </section>
        <Link to="/" className="text-link">
          Volver a mis videos <ArrowRight size={16} />
        </Link>
      </main>
    </Layout>
  );
}
