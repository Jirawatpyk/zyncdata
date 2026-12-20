# Self-hosted fonts

These files are loaded with `next/font/local` in `src/app/layout.tsx`. Because the fonts are in the repo, a build never downloads them from Google Fonts. This avoids [vercel/next.js#99114](https://github.com/vercel/next.js/issues/99114), where Google sometimes returns `/l/font?kit=…` URLs that Next 16.1's Turbopack font loader cannot parse.

| File | Family | Axis | Subset | Source |
|---|---|---|---|---|
| `nunito-latin-var.woff2` | Nunito v32 | wght 200–1000 | latin | fonts.gstatic.com |
| `inter-latin-var.woff2` | Inter v21 | wght 100–900 | latin | fonts.gstatic.com |
| `open-sans-latin-var.woff2` | Open Sans v44 | wght 300–800 | latin | fonts.gstatic.com |
| `noto-sans-thai-thai-var.woff2` | Noto Sans Thai v29 | wght 100–900 | thai | fonts.gstatic.com |

All four fonts are under the SIL Open Font License 1.1. See `OFL.txt`.

To update a font, request `https://fonts.googleapis.com/css2?family=<Family>:wght@<min>..<max>` with a Chrome User-Agent, and copy the woff2 URL from the subset's `@font-face` block.
