import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
export const importDirectVideo = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ url: z.string().url().max(2048), authorized: z.literal(true) }))
  .handler(async ({ data, context }) => {
    const { importAuthorizedVideo } = await import('./video.server');
    return importAuthorizedVideo(data.url, context.supabase, context.userId);
  });
