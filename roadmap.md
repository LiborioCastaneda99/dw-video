# VideoFlow
- [x] Crear interfaz comercial, historial, ayuda y administración con ejemplos identificados.
- [x] Implementar archivos privados, historial persistente y descarga autorizada.
- [x] Validar URLs, tamaño y fuentes seguras, con pruebas.
- [x] Comprobar interfaz y descargas en navegador.
- [x] Confirmar perfiles: uso sin cuenta elegido.
- [x] Revisar el enlace de Facebook enviado y explicar las opciones de descarga autorizada.
- [ ] Definir acceso administrativo real: requiere una identidad de administrador elegida por el propietario.
- [x] Implementar experiencia tipo SaveFrom (Facebook, Instagram, TikTok y YouTube con vista previa, selector HD/SD/Audio y descarga directa) junto con microservicio propio `extractor/` (`yt-dlp` + `ffmpeg`) listo para Railway/Render/Docker.
- [ ] Desplegar `extractor/` en Railway/Render/Docker y configurar `EXTRACTOR_API_URL` y `EXTRACTOR_API_KEY` en Lovable Secrets.
