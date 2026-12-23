# Daybreak — Installable PWA

**Daybreak** is a calm, offline-first Progressive Web App (PWA) with zero external dependencies, zero ads, and 100% local privacy.

## Features
- **Today**: Greeting, waking-day progress horizon, prioritized task list (star top 3, inline edit, link to Focus timer), daily reflection prompts, and instant scratchpad (`Copy`, `To task`, `.txt` export).
- **Focus & Reset**: Circular focus timer (`25m`, `50m`, `5m`, `15m`, `Stopwatch`, custom), session log, **offline Web Audio API soundscapes** (*Soft rain*, *Warm noise*, *Ocean surf* + gentle chime), and guided **Breathe** mode.
- **Everyday Toolkit**:
  - **Split Bill & Tip** (`₦`, `$`, `€`, `£`, `₹`, `¥`, `CA$`, `A$`, `R`, `KSh`, `GH₵`), optional VAT/tax, rounding, shareable summary.
  - **Unit Converter** (bidirectional Length, Weight, Temp, Volume, Speed, Data, Area + quick reference table).
  - **World Time Planner** with drag-to-compare meeting slider and working/quiet hour indicators.
  - **Percent & Quick Math** (4 everyday calculators with copy-on-click).
- **Habits**: 7-day rolling check-in grid, streaks, and daily momentum ring.
- **Full PWA Support**:
  - `manifest.webmanifest` with standalone display mode, maskable icons, and app shortcuts (*Today*, *Focus*, *Toolkit*, *Habits*).
  - `sw.js` offline-first service worker with versioned caching and update toast prompt.
  - One-click **Install** button (Chromium/Android/Desktop) + guided *Add to Home Screen* modal for iOS Safari.
  - Automatic light/dark/system theme switcher with dynamic `theme-color`.
  - JSON backup export, import, and reset.

## Run Locally
Service workers require `http://localhost` (or `https://` in production):

```bash
cd daybreak
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Deploy (to install on your phone or anywhere)
Because this is a pure static site with relative paths (`./`), deploy the `daybreak/` folder directly to any HTTPS static host:
- **Cloudflare Pages**: Drag & drop the `daybreak/` folder in the dashboard.
- **Netlify**: Drag & drop the `daybreak/` folder onto Netlify Drop.
- **GitHub Pages**: Push the files to a repo and enable Pages from the root branch.
- **Vercel**: Run `npx vercel` inside `daybreak/`.

## Install Instructions
- **Android (Chrome / Edge / Brave)**: Open the deployed HTTPS URL and tap **Install** in the header (or the browser menu → *Install app*).
- **iPhone / iPad (Safari)**: Open the URL, tap **Install** (or Safari's **Share** icon → *Add to Home Screen* → *Add*).
- **Desktop (Chrome / Edge)**: Click the **Install** button in the header or the install icon in the address bar.
