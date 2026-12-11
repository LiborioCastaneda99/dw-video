<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## VideoFlow architecture
- Use TanStack Start route files for each page and authenticated server functions for direct video imports; this keeps private operations verified server-side.
- Keep validation and platform detection in src/lib/video.ts and tests in src/test; both client and server share the access rules.
- Use private Cloud Storage and owner-scoped videos rows with anonymous guest sessions; no video content or history is persisted in browser storage.
- Demo records remain client-side and explicitly labeled, with no download controls; examples must never be mistaken for real files.
- Direct imports use a strict HTTPS hostname allowlist, reject redirects and enforce a streamed 20 MB cap; arbitrary remote fetching is not permitted.
- Social video extraction (Facebook, Instagram, TikTok, YouTube) delegates exclusively to the configured `EXTRACTOR_API_URL` microservice (`extractor/` with `yt-dlp` + `ffmpeg`) authenticated via server-side `EXTRACTOR_API_KEY`, validating that all returned download/preview/thumbnail URLs match the extractor origin.
- Administration is an explicitly public demonstration only until an authenticated administrator is defined; no private aggregate data is exposed there.
