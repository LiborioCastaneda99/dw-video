CREATE OR REPLACE FUNCTION public.enforce_video_quota() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.owner_id::text, 0));
  IF (SELECT count(*) FROM public.videos WHERE owner_id = NEW.owner_id) >= 5 THEN RAISE EXCEPTION 'Has alcanzado el límite de 5 videos.'; END IF;
  RETURN NEW;
END; $$;
DROP POLICY "Owners upload videos" ON storage.objects;
CREATE POLICY "Owners upload videos" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'videos' AND (storage.foldername(name))[1] = (select auth.uid())::text AND EXISTS (SELECT 1 FROM public.videos v WHERE v.storage_path = name AND v.owner_id = (select auth.uid())));
CREATE OR REPLACE FUNCTION public.require_video_removal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'videos' AND name = OLD.storage_path) THEN RAISE EXCEPTION 'Elimina el archivo antes de borrar su registro.'; END IF;
  RETURN OLD;
END; $$;
REVOKE ALL ON FUNCTION public.require_video_removal() FROM PUBLIC, anon;
CREATE TRIGGER videos_removal BEFORE DELETE ON public.videos FOR EACH ROW EXECUTE FUNCTION public.require_video_removal();