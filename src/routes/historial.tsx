import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft, CloudUpload, LockKeyhole } from 'lucide-react';
import { Layout } from '@/components/layout';
import { VideoHistory } from '@/components/video-history';
import { metadata } from '@/lib/video';
export const Route = createFileRoute('/historial')({ head: () => metadata('Tu historial', 'Consulta y descarga tus archivos privados de VideoFlow.'), component: History });
function History() { return <Layout active="Historial"><main className="inner-page container"><Link to="/" className="text-link"><ArrowLeft size={15}/>Volver al inicio</Link><div className="page-heading"><div><span className="section-kicker">TU ESPACIO PERSONAL</span><h1>Todo lo que has hecho fluir.</h1><p>Tus videos, organizados y a un clic de distancia.</p></div><Link to="/" className="primary-button"><CloudUpload size={17}/>Añadir un video</Link></div><div className="info-banner"><LockKeyhole size={18}/><span>Este historial es privado y está vinculado a tu sesión de invitado en este navegador. No borres los datos del sitio si quieres conservar el acceso.</span></div><div className="history-card"><VideoHistory/></div><p className="page-footnote">Hasta 5 archivos por sesión · 50 MB por archivo · Elimina los videos que ya no necesites.</p></main></Layout>; }
