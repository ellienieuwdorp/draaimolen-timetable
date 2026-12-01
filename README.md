# Draaimolen Timetable

An unofficial timetable for Draaimolen Festival 2026 that works offline once it's loaded (PWA). It is not affiliated with Draaimolen.

Live at https://draaimolen-timetable.saus.haus/

<img src="docs/screenshot.png" width="320" alt="The Friday grid at 19:40, with a mint line marking the current time">

## Development

```sh
npm install
npm run dev       # dev server
npm test          # unit tests (Vitest)
npm run e2e       # browser tests (Playwright); run `npx playwright install` first
npm run build     # production build in dist/
```

To see the app at a given moment of the festival, add `?now=YYYY-MM-DDTHH:MM` (Amsterdam time) to the URL, for example `http://localhost:5173/?now=2026-09-04T19:40`.

`npm run fetch-data` downloads the timetable and artist info from Draaimolen's public Sanity API and regenerates `public/data.json`, the artist images in `public/img/` and the app icons in `public/icons/`. Add `-- --force` to download existing artist images again.

The display font, Druk Wide, is commercial and not in this repo. Put your own licensed copy at `public/fonts/druk-wide-medium.otf`; without it the app falls back to Arial Black.

Analytics are off by default. The Umami snippet in `index.html` is only included when `VITE_UMAMI_WEBSITE_ID` is set at build time. It points at my own Umami instance and domain, so change those if you deploy your own copy.

## Stack

Vite, Preact, TypeScript and vite-plugin-pwa.

## License

MIT, see [LICENSE](LICENSE). The festival data and artist photos belong to Draaimolen and the artists.
