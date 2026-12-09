# Vet On Care Animal Clinic & Surgery: website

A static, one-page website. No build step: open `index.html` in a browser,
or upload this folder to any static host (Netlify, Vercel,
GitHub Pages, cPanel).

## Before going live

1. **Clinic details**: edit `assets/js/config.js`. The phone number, WhatsApp
   number, email, address, map search and opening hours shown on the page
   all come from that file. The values there now are placeholders.
2. **Logo**: the clinic's logo is already in `assets/img/` (`logo.png`,
   `logo-512.png`, `favicon.png`, `apple-touch-icon.png`). To change it, replace
   those files and keep the same names.
3. Read through the service list, surgery list and FAQ answers in
   `index.html` and adjust them to what the clinic actually offers.

## Bookings sheet and AI data analyst

`apps-script/` holds a Google Apps Script that saves every booking to a
Google Sheet and adds an AI analyst menu. Setup: `apps-script/README.md`.
Then paste the web app URL into `bookingSheetUrl` in `assets/js/config.js`.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The page |
| `assets/css/styles.css` | All styling |
| `assets/js/config.js` | Clinic details (edit this) |
| `assets/js/main.js` | Menu, scroll reveal, opening hours, booking form (WhatsApp + sheet) |
| `assets/js/chat.js` | Chat bubble (connects to the AI assistant when `chatServer` is set) |
| `apps-script/` | Google Sheets bookings + AI data analyst |
| `assets/img/` | Logo and favicon |
| `design-system/vet-on-care/MASTER.md` | Design system generated with the UI UX Pro Max skill |

## How booking works

The booking form has no server. When a visitor presses send, it opens
WhatsApp with their details already typed out, addressed to the clinic's
WhatsApp number from `config.js`.

## Publishing on GitHub Pages

`.github/workflows/pages.yml` publishes `index.html` and `assets/` whenever
they change on `main`.

One-time setup: **Settings → Pages → Build and deployment → Source:
GitHub Actions**. Then re-run the workflow from the **Actions** tab, or push
any change.

Live site: https://njmeennabil.github.io/vet-on-care-project/
