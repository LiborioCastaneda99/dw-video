CREATE TABLE public.videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 180),
  platform text NOT NULL CHECK (platform IN ('Archivo propio','Enlace directo')),
  size bigint NOT NULL CHECK (size > 0 AND size <= 52428800),
  mime_type text NOT NULL CHECK (mime_type IN ('video/mp4','video/webm','video/quicktime')),
  storage_path text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'Disponible' CHECK (status IN ('Disponible','Eliminado')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX videos_owner_created_idx ON public.videos (owner_id, created_at DESC);
GRANT SELECT, INSERT, DELETE ON public.videos TO authenticated;
GRANT ALL ON public.videos TO service_role;
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read videos" ON public.videos FOR SELECT TO authenticated USING (owner_id = (select auth.uid()));
CREATE POLICY "Owners add videos" ON public.videos FOR INSERT TO authenticated WITH CHECK (owner_id = (select auth.uid()) AND storage_path LIKE ((select auth.uid())::text || '/%'));
CREATE POLICY "Owners delete videos" ON public.videos FOR DELETE TO authenticated USING (owner_id = (select auth.uid()));
CREATE OR REPLACE FUNCTION public.enforce_video_quota() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.videos WHERE owner_id = NEW.owner_id) >= 5 THEN RAISE EXCEPTION 'Has alcanzado el límite de 5 videos.'; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER videos_quota BEFORE INSERT ON public.videos FOR EACH ROW EXECUTE FUNCTION public.enforce_video_quota();
CREATE POLICY "Owners upload videos" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'videos' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Owners read stored videos" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'videos' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Owners delete stored videos" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'videos' AND (storage.foldername(name))[1] = (select auth.uid())::text);