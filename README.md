# Stream Preview

Browser-source overlay app for live streams (React + Vite, deployed on Vercel).

- `/`: landing page: who can use the studio (with preview links), how it works, widgets, architecture and the AI build timeline
- `/admin`: overlay studio (sign in with a hardcoded account)
- `/:username/preview`: transparent overlay for OBS / Streamlabs (Browser Source)

The landing page and studio use WebGL liquid glass (`src/components/GlassScene.jsx`) and install as PWAs
(`manifest.webmanifest` for the site, `admin.webmanifest` for the studio). The service worker never touches `/api` or overlay pages.

Layers: images (PNG/transparent/GIF/APNG/WebP), animated SVG, text and YouTube live chat.

## Environment variables
| Name | Purpose |
| --- | --- |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob store (assets + overlay configs). Added by `vercel blob create-store`. |
| `AUTH_SECRET` | HMAC secret for admin session tokens. |
| `YOUTUBE_API_KEY` | Optional. YouTube Data API v3 key for the styled, transparent chat. |

## Dev
```
npm i
npx vercel dev   # runs Vite + /api functions
npm run timeline # refresh src/data/timeline.json (Built with AI section) from git log
```
