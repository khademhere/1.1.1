# Wayfare Split

A group trip expense calculator, itinerary planner, and collaborative travel workspace. Track shared lodging, meals, transit, and misc receipts across currencies, view live per-person balances with minimum settlement transfers, pin receipts and planned stops on an interactive map, sync trips in real time with Firebase, and keep working offline as an installable PWA.

## Key Features

- **Flexible Expense Splitting**: Split receipts equally, by custom amounts, by weight, or by percentage, with support for itemized line-item splits, multiple payers, recurring expenses, tags, saved split presets, and discussion comments.
- **Live Balances & Minimum Transfers**: Real-time per-person balance calculations using integer minor units, debt-simplification transfers, payment handle links/QR codes, friendly reminder messages, and settlement payment proofs.
- **AI Receipt Scanning & Quick Entry**: Server-side Express endpoints backed by the Gemini API (`/api/scan-receipt` and `/api/parse-expense`) to scan receipt photos (with currency symbol, location, and EXIF/device GPS detection) and parse natural-language expense notes.
- **Multi-Currency & FX Conversion**: Support for multiple trip currencies with live exchange rates via Frankfurter (cached for offline use) and an in-app currency converter.
- **Bank & Card CSV Bulk Import**: RFC-4180 CSV upload or paste modal with automatic column mapping, sign/date format detection, duplicate and refund checks, editable preview rows, and batch import.
- **Day-by-Day Itinerary Planner**: Schedule trip stops with start/end times, cities, coordinates, estimated costs, notes, Planned vs. Actual summaries, daily budget progress bars, memory photos, and one-click conversion to logged expenses.
- **Interactive Trip Map**: Leaflet + OpenStreetMap receipt and itinerary stop pinning with `All Pins`, `Receipts`, and `Itinerary` layers, city route distance estimates, D3 route visualization, city spending totals, and itinerary cross-links.
- **Budgets, Alerts & Analytics**: Group budget cap and per-category targets, threshold alerts, duplicate/unusually large expense flags, Recharts category pie/donut and daily spending charts, and per-traveler spend spotlight.
- **Collaboration & Trip Controls**: Multi-trip library, Google Sign-In cloud sync and sharing via Firestore (with owner-only trip unlocking and full `firestore.rules`), packing checklists, group polls, activity log with undo, and a **Trip Lock** mode for settled trips.
- **Exports & Offline PWA**: Installable Progressive Web App with offline receipt caching (`vite-plugin-pwa`), shareable trip recap card, CSV export, formatted PDF ledger export (`jspdf` + `jspdf-autotable`), and JSON backup import/export.

## Tech Stack

Exact packages matching `package.json`:

- **Frontend**: React `19.0.1`, TypeScript `7.0.2`, Vite `8.3.0`, Tailwind CSS `4.3.3` (`@tailwindcss/vite`), `lucide-react`, `motion`
- **Charts, Maps & Exports**: `recharts`, `d3`, `leaflet`, `jspdf`, `jspdf-autotable`, `qrcode`
- **Backend / API Server**: Express `4.21.2`, `dotenv`, `tsx`, `@google/genai` `2.4.0`
- **Cloud & Offline**: Firebase `13.5.1` (Auth + Firestore), `vite-plugin-pwa` `2.0.0`
- **Tooling & Lint**: `eslint`, `@firebase/eslint-plugin-security-rules`, `esbuild`, `autoprefixer`, `@types/*`

## Environment Variables

Create a `.env` file in the project root (copying from `.env.example`). Refer to names only — never commit real keys or secrets.

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for AI features) | Server-side API key for `/api/scan-receipt` and `/api/parse-expense`. |
| `APP_URL` | Optional | Public URL where the app is hosted (for self-referential links and endpoints). |
| `PORT` | Optional | HTTP port for the Express server (defaults to `3000`). |
| `NODE_ENV` | Optional | Set to `production` to serve the built `dist/` bundle instead of Vite middleware. |
| `DISABLE_HMR` | Optional | Set to `true` to disable Vite HMR and file watching. |

> **Note on Firebase configuration**: Client Firebase initialization reads from `firebase-applet-config.json` at the project root (and Firestore access is governed by `firestore.rules` and `firebase-blueprint.json`). Supply your own Firebase project configuration file before deploying or sharing cloud-synced trips.

## Local Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   ```bash
   cp .env.example .env
   ```

   Set `GEMINI_API_KEY` in `.env` if you want to use receipt scanning and quick natural-language expense parsing.

3. **Start the development server**

   ```bash
   npm run dev
   ```

   Opens the Express + Vite middleware server at `http://localhost:3000`.

4. **Build and run for production**

   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

   Other useful scripts from `package.json`:

   - `npm run lint` — Type-check with `tsc --noEmit`
   - `npm run preview` — Preview the Vite build locally
   - `npm run clean` — Remove `dist` and `server.js`

5. **Run checks & unit tests**

   ```bash
   npx tsx --test src/utils/*.test.ts
   npx eslint firestore.rules
   ```

## Project Structure

- `server.ts` — Express server, Gemini API proxy endpoints (`/api/scan-receipt`, `/api/parse-expense`), and Vite middleware / static serving
- `src/App.tsx` — Main workspace shell coordinating trips, tabs, modals, locking, and cloud sync
- `src/components/` — UI panels for ledger, receipts, CSV import, scanner, itinerary planner, map, balances, transfers, packing, polls, activity feed, recap, and exports
- `src/services/cloudTrips.ts` — Firestore real-time trip synchronization and batched writes
- `src/utils/` — Pure business logic and `node:test` unit tests (splitting, settlements, budgets, itinerary, CSV import, geo-detection, FX rates, PDF/CSV export, etc.)
- `src/hooks/` — Online status and PWA install prompt hooks
- `firestore.rules` & `firebase-blueprint.json` — Firestore security rules and schema blueprint
- `public/` — PWA icons and vector app icon
