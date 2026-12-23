# Phase 2 Mobile App Architecture (React Native / Expo)

The TruckBharat backend (`/api/v1` + Socket.IO) is 100% API-first so **Android & iOS apps** connect with zero backend rewrites.

## Recommended Structure (3 Expo Apps or 1 Unified App)
1. **TruckBharat Customer App** (Play Store / App Store) — Shipper booking, UPI/Razorpay SDK, live map, LR/Invoice PDF viewer.
2. **TruckBharat Fleet Owner App** — Live load board push notifications (FCM), accept/bid, RC/Insurance camera scanner, payout ledger.
3. **TruckBharat Driver App (`हिं / EN`)** — Cab-style Duty ON/OFF, incoming booking ringtone alert, foreground/background GPS (`expo-location`), OTP start, camera POD (`expo-image-picker`), voice prompts & SOS button.

## API Mapping
- Auth: `POST /api/v1/auth/otp/request`, `POST /api/v1/auth/otp/verify`, `POST /api/v1/auth/login`
- Bootstrap & Quote: `GET /api/v1/public/bootstrap`, `POST /api/v1/public/quote`
- Bookings & Trips: `GET /api/v1/bookings`, `POST /api/v1/bookings`, `POST /api/v1/bookings/:id/accept`, `POST /api/v1/bookings/:id/bids`, `POST /api/v1/bookings/:id/status`, `POST /api/v1/bookings/:id/location`
- Fleet & Wallet: `GET/POST /api/v1/fleet/vehicles`, `GET/POST /api/v1/fleet/drivers`, `GET /api/v1/fleet/wallet`, `POST /api/v1/fleet/payouts`
- Realtime Events (Socket.IO): `booking:created`, `booking:new_load`, `booking:updated`, `booking:location`, `booking:bid_placed`, `settings:updated`

> Tip: Drivers can already install `/driver` on Android right now via Chrome → **Add to Home Screen** (PWA manifest is pre-configured).
