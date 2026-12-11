import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const importDirectVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ url: z.string().url().max(2048), authorized: z.literal(true) }))
  .handler(async ({ data, context }) => {
    const { importAuthorizedVideo } = await import("./video.server");
    return importAuthorizedVideo(data.url, context.supabase, context.userId);
  });

export const extractSocialVideoFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ url: z.string().url().max(2048), authorized: z.literal(true) }))
  .handler(async ({ data }) => {
    const { extractSocialVideo } = await import("./video.server");
    return extractSocialVideo(data.url);
  });

export const saveExtractedVideoFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      downloadUrl: z.string().url().max(4096),
      title: z.string().min(1).max(240),
      platform: z.enum(["Facebook", "Instagram", "TikTok", "YouTube"]),
    }),
  )
  .handler(async ({ data, context }) => {
    const { saveExtractedVideoToHistory } = await import("./video.server");
    return saveExtractedVideoToHistory(
      data.downloadUrl,
      data.title,
      data.platform,
      context.supabase,
      context.userId,
    );
  });
