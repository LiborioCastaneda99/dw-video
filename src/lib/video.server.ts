import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { validateDirectUrl, validateMedia } from './video';
export async function importAuthorizedVideo(raw: string, client: SupabaseClient<Database>, ownerId: string) {
  const url = validateDirectUrl(raw);
  const response = await fetch(url.href, { redirect: 'error', signal: AbortSignal.timeout(30000), headers: { Accept: 'video/mp4,video/webm,video/quicktime' } }).catch(() => { throw new Error('La fuente no permite acceder al video o intenta redirigir. Sube el archivo autorizado desde tu dispositivo.'); });
  if (!response.ok || !response.body) throw new Error('La fuente no permite acceder al archivo.');
  const mime = response.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
  const limit = 20 * 1024 * 1024;
  const declaredSize = Number(response.headers.get('content-length'));
  if (declaredSize > limit) { await response.body.cancel(); throw new Error('La importación directa admite videos de hasta 20 MB. Sube el archivo desde tu dispositivo si pesa hasta 50 MB.'); }
  if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(mime)) { await response.body.cancel(); throw new Error('El enlace no apunta a un archivo MP4, WEBM o MOV.'); }
  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > limit) { await reader.cancel(); throw new Error('El archivo supera el límite de 20 MB para enlaces directos.'); } chunks.push(new Uint8Array(value)); }
  validateMedia(mime, size);
  const filename = decodeURIComponent(url.pathname.split('/').pop() ?? 'video.mp4').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'video.mp4';
  const path = `${ownerId}/${crypto.randomUUID()}/${filename}`;
  const record = await client.from('videos').insert({ owner_id: ownerId, name: filename, platform: 'Enlace directo', size, mime_type: mime, storage_path: path }).select().single();
  if (record.error) throw new Error('No se pudo guardar el video. Comprueba el límite de 5 archivos de tu sesión.');
  const upload = await client.storage.from('videos').upload(path, new Blob(chunks, { type: mime }), { contentType: mime });
  if (upload.error) { await client.from('videos').delete().eq('id', record.data.id); throw new Error('No se pudo guardar el archivo autorizado.'); }
  return record.data;
}
