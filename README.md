# EventPass — Event Ticket Booking System

A full-stack Single Page Application (SPA) for discovering upcoming events, reserving tickets, managing bookings, and administering event capacity.

---

## Product Details

### Tech Stack
- **Backend:** Node.js, Express (`^5.3.0`), SQLite (`express-sqlite/database/db.js`), `bcrypt`, `jsonwebtoken`, `dotenv`, Jest, Supertest
- **Frontend:** React (`^19.3.1`), TypeScript (`.tsx`), Vite (`^8.4.0`), Tailwind CSS v4 (`@tailwindcss/vite`)

### Key Features
- **Authentication:** User registration and login with `bcrypt` password hashing and JWT Bearer tokens (`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`).
- **Upcoming Events Dashboard:** Displays all upcoming events ordered by date with **keyset (cursor-based) infinite pagination** (`GET /api/events`) and live **booked vs. total seat** occupancy bars.
- **Search & Filtering:** Filter events by name, venue, category, date range, and ticket price range (`GET /api/events/search`).
- **Ticket Booking:** Select ticket quantities on each event card (`POST /api/events/:id/book`). Booking multiple times on the same event appends tickets to your active confirmed booking. Booking is automatically disabled when an event is sold out or has already started.
- **My Bookings:** Lists the signed-in user's bookings (`GET /api/bookings/me`) with status filters (`All`, `Confirmed`, `Cancelled`) and an inline **Cancel** action (`POST /api/bookings/:id/cancel`) for upcoming confirmed bookings, restoring seats atomically.
- **Admin Event Manager:** Role-gated (`admin`) dashboard to create, update, delete events, add seats (`POST /api/events/:id/add-seats`), and monitor booked/open/total seat counts across all events.

### Project Structure
```text
Project/
├── Backend/
│   ├── express-sqlite/database/   # SQLite connection (db.js) and SQL migrations (001..005)
│   ├── middleware/                # JWT auth (auth.js) & role authorization (authorize.js)
│   ├── routes/                    # auth.js, events.js, bookings.js
│   ├── utils/                     # Shared SQL event + seat aggregation queries (eventQueries.js)
│   ├── tests/                     # Jest & Supertest suites (events.test.js, bookings.test.js)
│   ├── .env.example               # Sample environment configuration
│   └── index.js                   # Express server entry point (port 3000)
└── Frontend/
    ├── src/
    │   ├── components/            # AuthPage, EventsDashboard, MyBookingsPage, AdminEventsPage
    │   ├── services/              # Typed fetch API client (api.ts)
    │   ├── types/                 # TypeScript interfaces (auth.ts, event.ts, booking.ts)
    │   ├── utils/                 # Formatting helpers (format.ts)
    │   ├── App.tsx                # Root shell & navigation
    │   └── index.css              # Tailwind CSS v4 import & custom animations/typography
    ├── index.html
    └── vite.config.ts             # Vite + Tailwind plugin + /api proxy to localhost:3000
```

---

## How to Start

### 1. Prerequisites
- Node.js (v18+ recommended; tested on Node.js v24)
- npm *(Note: on Windows PowerShell with restricted script execution, use `npm.cmd` instead of `npm`.)*

### 2. Configure Backend Environment
Create `Backend/.env` from `Backend/.env.example`:

```bash
cp Backend/.env.example Backend/.env
```

Environment variables used in `Backend/.env`:
```env
PORT=3000
NODE_ENV=development
JWT_SECRET=change-me-to-a-strong-secret
JWT_EXPIRES_IN=1h
```

### 3. Start the Backend Server
```bash
cd Backend
npm install
npm run dev
```
The Express API runs at `http://localhost:3000` (SQLite migrations in `Backend/express-sqlite/database/migrations/` run automatically on startup).

Run backend tests:
```bash
npm test -- --runInBand
```

### 4. Start the Frontend App
Open a new terminal:
```bash
cd Frontend
npm install
npm run dev
```
The Vite dev server runs at `http://localhost:5173` and proxies `/api` requests to `http://localhost:3000`.

Build & lint checks:
```bash
npm run build
npm run lint
```

---

## How to Create an Admin ID

Run either command from inside the `Backend` directory:

### Option 1: Create a new Admin account directly
```bash
node -e "const db = require('./express-sqlite/database/db'); const bcrypt = require('bcrypt'); const crypto = require('crypto'); const hash = bcrypt.hashSync('admin123', 10); db.prepare('INSERT INTO users (id, username, password_hash, role) VALUES (?, ?, ?, ?)').run(crypto.randomUUID(), 'admin', hash, 'admin'); console.log('Admin created: admin / admin123');"
```

### Option 2: Promote an existing registered user to Admin
```bash
node -e "const db = require('./express-sqlite/database/db'); const res = db.prepare(\"UPDATE users SET role = 'admin', updated_at = CURRENT_TIMESTAMP WHERE username = ?\").run('your_username'); console.log('Updated rows:', res.changes);"
```
> If the promoted user is already signed in, sign out and sign back in so a fresh JWT containing `role: "admin"` is issued.

---

## AI Usage

- **Tool Used:** Antigravity
- **Backend:**
  - Created the initial backend skeleton and directory structure (`Backend/`, `routes/`, `middleware/`, and `express-sqlite/`).
  - Initialized `Backend/package.json` and installed core packages (`express`, `nodemon`, `bcrypt`, `jsonwebtoken`, `dotenv`).
- **Frontend:**
  - Designed and styled the layout across the SPA using a balanced black-and-white borderless visual system (full-width navigation bar, Events Dashboard grid, My Bookings list, and Admin Event Manager).
  - Crafted the authentication page styling and **ticket CSS** in detail:
    - Center-split bold cursive `EventPass` wordmark (`Dancing Script` via `.font-cursive` with `-webkit-text-stroke` weight boost) spanning the black left panel (`Event` in white) and white right panel (`Pass` in black).
    - Borderless **event-ticket shaped** 3-step container (`bg-white/[0.07]`) using left/right circular black cutouts (`-left-3` / `-right-3` `rounded-full bg-black`), a subtle embossed ticket SVG watermark, and `ADMIT ONE` ticket header.
    - Custom stadium-seat SVG step badges (`SeatStepBadge`) connected vertically with flow lines and downward chevron arrows (`Step 01` → `Step 02` → `Step 03`).
    - Smooth mode-switching CSS animations: sliding active tab pill (`cubic-bezier(0.22, 1, 0.36, 1)`), collapsible `grid-rows-[0fr]` / `grid-rows-[1fr]` transition for the Confirm Password field, and `@keyframes modeFadeSlide` (`.animate-mode-fade`) for headings and alerts.
