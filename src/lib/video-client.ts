import { supabase } from '@/integrations/supabase/client';
import { validateMedia, type VideoRecord } from './video';
export async function guestSession() {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;
  const result = await supabase.auth.signInAnonymously();
  if (result.error || !result.data.session) throw new Error('No se pudo abrir tu sesión privada. Inténtalo de nuevo.');
  return result.data.session;
}
export async function listVideos(): Promise<VideoRecord[]> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return [];
  const result = await supabase.from('videos').select('*').order('created_at', { ascending: false });
  if (result.error) throw new Error('No se pudo cargar tu historial.');
  return result.data;
}
export async function uploadVideo(file: File) {
  validateMedia(file.type, file.size);
  const session = await guestSession();
  const path = `${session.user.id}/${crypto.randomUUID()}/${file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)}`;
  const record = await supabase.from('videos').insert({ owner_id: session.user.id, name: file.name.slice(0, 180), platform: 'Archivo propio', size: file.size, mime_type: file.type, storage_path: path }).select().single();
  if (record.error) throw new Error(record.error.message.includes('límite') ? 'Has alcanzado el límite de 5 videos. Elimina uno en tu historial.' : 'No se pudo registrar el video.');
  const stored = await supabase.storage.from('videos').upload(path, file, { contentType: file.type });
  if (stored.error) {
    await supabase.from('videos').delete().eq('id', record.data.id);
    throw new Error('No se pudo subir el archivo. Verifica el formato y el límite de 50 MB.');
  }
  return record.data;
}
export async function signedVideo(record: VideoRecord, download = false) {
  const { data, error } = await supabase.storage.from('videos').createSignedUrl(record.storage_path, 120, download ? { download: record.name } : {});
  if (error) throw new Error('El archivo ya no está disponible.');
  return data.signedUrl;
}
export async function removeVideo(record: VideoRecord) {
  const removed = await supabase.storage.from('videos').remove([record.storage_path]);
  if (removed.error) throw new Error('No se pudo eliminar el archivo.');
  const { error } = await supabase.from('videos').delete().eq('id', record.id);
  if (error) throw new Error('No se pudo actualizar el historial.');
}
