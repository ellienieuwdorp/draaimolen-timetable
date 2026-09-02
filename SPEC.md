# Draaimolen Pocket Timetable — build spec

Official proof of concept for Draaimolen Festival 2026 (MOB Complex, Tilburg; Fri 4 & Sat 5 Sep 2026, doors 12:00, last set ends 00:30; Opening Concert Thu 3 Sep at 013, 20:00–00:00). Installable PWA, fully offline, mobile first. One scrolling screen, every control under the thumb.

Data contract: `src/types.ts`. Producer: `build/fetch.ts` → `public/data.json` + `public/img/*.webp`. Consumer: the app, which imports `data.json` at build time (bundled, never fetched at runtime).

## Stack (fixed)

Vite 6 + Preact 10 + TypeScript, `vite-plugin-pwa` (Workbox precache of everything in `dist/`, `registerType: 'autoUpdate'`). No CSS framework, no date library, no search library, no router library (hash for open sheet is fine). Deploy target: Vercel static (`vite build` → `dist/`). Node 26. Fonts: `public/fonts/druk-wide-medium.otf` (display), Inter via system fallback stack only (do not load Inter from Google Fonts; use `"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`).

## Visual language (from the official site, use exactly)

- Ground `#050505`, foreground `#eeeeee`. Muted text = foreground at 62% / 38%. Hairlines = foreground at 14%.
- Display face: Druk Wide Medium, uppercase, `line-height: 0.9–1.1`, `letter-spacing: 0`. Everything in Druk Wide is uppercase (set names, stage names, day names, labels). Body: Inter/system, 15px/1.5.
- Frost chip: `background: rgba(238,238,238,.09)`; `backdrop-filter: blur(16px) saturate(120%)`; `box-shadow: inset 2px 2px 3px rgba(238,238,238,.14), inset -2px -2px 3px rgba(0,0,0,.35)`; radius 14px (set blocks, chips), round for the dock buttons.
- Background: a fixed, blurred organic gradient in the site's palette (amber `#aa762d`, olive `#9b924c`, teal `#025449`, deep teal `#053030`, black). Implement as CSS radial gradients on a fixed full-screen layer (`position: fixed; inset: 0; z-index: -1`); no photo needed for the POC.
- Semantic colours, exactly two: mint `#2fd39a` = now / live; amber `#e0a94f` = starred (block fill `rgba(224,169,79,.22)`, text `#ffe6bd`).
- Past sets: same chip at 38% opacity. Never a different colour.
- Dark only. `color-scheme: dark`.

## Screen: the grid

- Vertical time axis (sticky left gutter, ~34–40px, hour labels `HH:00` in tabular figures, muted). Stages are columns. On phones exactly **three columns fit** the viewport width (column width = `(100vw − gutter) / 3`); the column strip scrolls horizontally with `scroll-snap-type: x mandatory`, snap per column. Tablet/desktop ≥ 768px: all six columns fit, no horizontal scroll.
- Scale: 1 hour = 72px on phones (blocks are tall; long b2b names wrap on many lines inside the block). Block text: Druk Wide, uppercase, ~11px, plus `HH:MM–HH:MM` in body face 11px muted underneath. Small tag line above the name for `live` / `hybrid` in mint 9px uppercase tracked, when present.
- **Days are one continuous vertical scroll**: Thursday section (single "013" column, three sets), then Friday, then Saturday. Between days, a **separator** exactly fills the gap between the last set of one day and the first set of the next (no dead hours): a full-width hairline on top and the day name in Druk Wide + `5 Sep · doors 12:00` in muted body text. No fill of its own; the background runs through. Ordinary scrolling content, not sticky.
- **Top band** (sticky, `position: sticky; top: 0`): painted solid ground colour from the very top edge including the notch (`padding-top: env(safe-area-inset-top)`), fading to transparent only below the stage headers (`linear-gradient` + `backdrop-filter: blur(8px)`). Row 1: current day name in Druk Wide 13px + `4 Sep · 12:00 – 00:30` muted. Row 2: stage names in Druk Wide 12px, aligned to the columns (they scroll horizontally with the columns). Hairline under row 2.
- **Header day switch**: the day label is driven by which separator has scrolled under the band (`IntersectionObserver` per separator, `rootMargin` = band height). Crossfade ~200ms opacity, none under `prefers-reduced-motion`. Reverses when scrolling back.
- **Now**: mint horizontal line across all columns at the current time with a small pill label `HH:MM` in the gutter; soft mint glow. Everything above it (past) is veiled: past blocks at 38% opacity. Sets currently playing get a 1.5px mint outline (`outline-offset: -1px`). No progress bar. Updates every 30s.
- **Initial scroll**: on every cold open during the festival, scroll so the now-line sits one third down the viewport. Restore scroll position only within the same session (sessionStorage). On `visibilitychange` back to visible after > 30 min hidden, re-scroll to now. Before the festival: open at the top of Friday. Between Fri 00:30 and Sat 04:00: open at the end of Friday; Sat 04:00–11:59: open on the Saturday separator. After Sat 00:30: open at the top of Saturday, all veiled.
- Day label text outside opening hours: before Thu: "Friday · doors 12:00 · in 1 d 14 h" style countdown in the band's row 1 muted part.
- Tap a set block → artist sheet. One block = one action. No star on blocks.

## Dock (bottom right, all screens)

Two round 48px frost buttons, 8px apart, `right: 16px; bottom: calc(16px + env(safe-area-inset-bottom))`. On the grid: **★ filter** (with a small count badge of starred sets; amber fill when active) and **search** (magnifier icon, no text). On the artist sheet: **★ star this set** (amber when starred) and **✕**. On the search sheet: **✕** alone. Same positions always. Under an open keyboard the dock is positioned from `visualViewport` so it stays visible.

## ★ filter

Toggles: non-starred blocks fade to 12% opacity (still tappable? no — `pointer-events: none` on faded). Positions never change. Persist filter state in sessionStorage only.

## Artist sheet

Bottom sheet over the grid, `top: ~10vh`, ground `rgba(6,10,9,.88)` + blur, radius 26px top corners, drag handle. Content scrolls inside the sheet. Order: portrait (4:5, radius 14px, max-height 45vh, `object-fit: cover`), title (Druk Wide 20px uppercase), one line `STAGE · Fri 21:30 – 22:30 · starts in 1 h 50` (stage in Druk Wide 11px; countdown in mint when upcoming, "on now" in mint when playing, "ended" muted when past), bio paragraphs (body 15px/1.5), then, only if the artist has SoundCloud links: label `LISTEN ON SOUNDCLOUD` (10px tracked uppercase muted) and a row of round 40px frost buttons, **one per link**, each with the SoundCloud cloud glyph (inline SVG; use a faithful SoundCloud logo path), opening the link in a new tab (`target=_blank rel=noopener`). Sets whose artist has no links end at the bio. No prev/next, no share, no calendar, no Instagram.
- Close: dock ✕, tap on the dimmed backdrop, or drag the handle down 80px (drag only on the handle, never on content). Back button/hash: opening a sheet pushes `#set/<id>`; browser back closes.
- Sets with `artistSlug: null`: show title, time, and "No artist info yet." Never crash.

## Search sheet

Opens from the dock magnifier, sheet at `top: 8vh`, input auto-focused (keyboard up). Input is a frost chip with the magnifier icon, placeholder "Artist or stage".
- **At rest (empty query)**: section label `STARRED · NEXT UP`, then every starred set across all days ordered by start, each row: title (Druk Wide 12px), second line `Fri 21:30 – 22:30 · Strobe · in 1 h 50` (or `on now` mint), a ★ at the right. Finished starred sets under a second label `EARLIER` at 40% opacity. Empty state when nothing starred: one muted line "Star a set and it shows up here."
- **Typing**: instant local filter over all sets: match on set title, every artist name fragment (split on ` b2b `, ` x `, ` & `, `,`, ` ft. `, ` presents `, ` meets `), stage name; lowercase, `normalize('NFD')` strip diacritics, also strip `$€¥`-style glyphs to letters where obvious (`¥→y`, `$→s`, `€→e`, `ø→o`). Highlight the matched substring in mint. Rows show day, time, stage. Starred rows show ★. Tap → artist sheet (search sheet closes, artist sheet opens).
- Close: dock ✕ (visible above the keyboard), tap on backdrop, keyboard Done dismisses only the keyboard.

## Time

All times are Europe/Amsterdam (+02:00 on these dates). "Now" comes from the device clock converted with `Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', ... })` or by parsing the ISO strings with their explicit offsets — never from local-time assumptions. Testing hook: `?now=2026-09-04T19:40` (interpreted as Europe/Amsterdam) freezes the clock; also honoured while the app is installed. `src/time.ts` owns: now, festival state (`before`, `thu`, `fri`, `night-fri`, `sat`, `after`), countdown formatting (`in 1 h 50`, `in 1 d 14 h`, `on now`, `ended`), and gets a vitest file.

## Persistence

Starred set ids: `localStorage` key `draaimolen:starred` (JSON array), mirrored to IndexedDB (`idb` not needed; ~20 lines with the raw API) so installed-app data survives Safari's 7-day eviction of non-installed sites. On boot: read localStorage; if empty, fall back to IndexedDB.

## PWA / offline

- `vite-plugin-pwa` precaches everything. Portraits are in `public/img/` and are part of the precache (≈3.5 MB). First visit = fully offline capable after load.
- Update flow: `autoUpdate`; when a new service worker activates, show a small non-blocking frost toast at the bottom left "Timetable updated" for 4 s. No reload prompt.
- `manifest`: standalone, portrait, theme `#050505`, icons 192/512 + maskable + apple-touch-icon 180 (generate from a simple SVG: dark ground, mint "DM" in Druk Wide is fine).
- iOS: `viewport-fit=cover`, `apple-mobile-web-app-status-bar-style: black-translucent`, safe-area insets respected top and bottom. A tiny first-run hint (once, dismissible, frost chip at the bottom) on iOS Safari when not installed: "Add to Home Screen for offline use" — keep it to one line.

## Accessibility / robustness

- Buttons are `<button>` with `aria-label`s. Set blocks are buttons. Focus visible. Text never clipped: blocks `overflow: hidden` with the name allowed to wrap; a block shorter than 40px shows the name only.
- `prefers-reduced-motion` disables the crossfade and sheet transitions.
- Works with JS data only; no network calls at runtime except SoundCloud links.
- No console errors in Chromium and WebKit.

## Out of scope (do not build)

Tabs, day switcher control, "on right now" strip, clashes, progress bars, calendar export, share, Instagram, tickets, info, line-up list, map, notifications, accounts, light theme, logo mark.
