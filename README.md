# TruckBharat — Indian Truck Booking Marketplace (Web + PWA + Docker)

A complete, production-ready **Indian Truck Booking Marketplace** modeled on **Porter**, **Vahak**, and **BlackBuck** — built with **Next.js 15, React 19, Tailwind CSS, Node.js, Express, TypeScript, Socket.IO, PostgreSQL 16, Redis 7, Nginx, and Docker**.

### 4 Complete Portals Included
1. **Public Landing Page (`/`)** — Indian expressway hero, instant live fare estimator, truck fleet catalog, popular India corridors, dynamic CMS banners, EN / हिं toggle, promos & FAQ.
2. **Customer Booking Portal (`/customer`)** — Instant or competitive bidding bookings, E-Way Bill threshold alerts (`> ₹50,000`), GST mode (`5% RCM` / `18% Forward` under SAC `996511`), Wallet/UPI/COD/Advance+Balance, live Leaflet GPS map tracking, printable **Digital LR (Bilty)** & **GST Tax Invoice**.
3. **Truck / Fleet Owner Portal (`/owner`)** — Live Socket.IO load board, **Accept** or **Place Bid**, manage trucks (RC/Insurance/Permit expiry), manage drivers, assign trips, earnings ledger & bank payout requests.
4. **Driver Partner App (`/driver`)** — Mobile-first, cab-booking style UI (**Ola/Uber/Porter Partner** style), 1-tap **Hindi / English (`हिं / EN`)** switch, huge **Duty ON/OFF** toggle, bold **Accept / Skip** load alert, **live waiting/detention timer**, **OTP trip start**, GPS update, **POD photo upload**, Call & **SOS** buttons.
5. **Business Owner Admin Dashboard (`/admin`)** — Dynamic control with **zero code deploys**: Brand name/tagline/GSTIN/announcement bar, Vehicle rate cards, Per-KM & Surge multipliers, Commission %, TDS %, Feature toggles, Homepage Banners CMS, Cities & Routes, Promo Codes, KYC approval queue, Users/Wallets, Payout UTR settlement, Support Tickets & Audit Logs.

---

## Demo Accounts (One-Click Switch Available on `/login`)

| Role | Email | Password | Demo OTP |
| :--- | :--- | :--- | :--- |
| **Admin (Business Owner)** | `admin@truckbharat.in` | `Demo@123` | `123456` |
| **Customer (Shipper)** | `customer@truckbharat.in` | `Demo@123` | `123456` |
| **Truck Owner (Fleet)** | `owner@truckbharat.in` | `Demo@123` | `123456` |
| **Driver Partner (हिं/EN)** | `driver@truckbharat.in` | `Demo@123` | `123456` |

---

## Quick Start — Option 1: Docker (Live VPS / Production)

```bash
git clone https://github.com/<your-username>/truckbharat-marketplace.git
cd truckbharat-marketplace
cp .env.example .env
# Edit .env and set strong JWT_SECRET and POSTGRES_PASSWORD
docker compose up -d --build
```
- Web App (via Nginx): `http://localhost` (or your server IP / domain)
- API Healthcheck: `http://localhost/api/v1/health`

See [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) for **Ubuntu VPS + Domain + Free Certbot SSL + GitHub Push/Pull updates**.

## Quick Start — Option 2: Local Dev (No Docker Required)

The backend uses a dual database adapter: **PostgreSQL 16** in Docker (`DB_CLIENT=pg`) and built-in **SQLite (`node:sqlite` on Node 22/24)** locally (`DB_CLIENT=sqlite`).

```bash
# Terminal 1 — Backend API + Socket.IO (auto-seeds Indian demo data)
cd backend
npm install
DB_CLIENT=sqlite npm run dev

# Terminal 2 — Frontend Next.js
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

## GitHub Push & Pull Workflow

```bash
git init
git add .
git commit -m "Initial commit: TruckBharat marketplace with Docker & CI"
git branch -M main
git remote add origin https://github.com/<your-username>/truckbharat-marketplace.git
git push -u origin main
```

To pull updates on your live VPS:
```bash
git pull origin main
docker compose up -d --build
```

## Phase 2 — Native Mobile Apps (Android & iOS)
All endpoints are cleanly versioned under `/api/v1/*` with JWT Auth & Socket.IO rooms. See [docs/MOBILE_APP_ARCHITECTURE.md](docs/MOBILE_APP_ARCHITECTURE.md).
