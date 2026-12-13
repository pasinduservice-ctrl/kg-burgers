# KG BURGERS Driver Tracking System — Source Pack

This is a starter source project for the KG BURGERS fleet workflow. It includes a Supabase schema with row-level security, a lightweight admin web dashboard scaffold, and a Flutter driver app scaffold.

## Important status
- Source code only: Android APK/AAB and iOS IPA are **not** built in this ZIP.
- Background location requires real-device testing and platform permission setup. A 10-second interval is a target; Android/iOS may throttle updates.
- Drivers must be told when tracking is active. The app shows an active-duty status and uses OS location permissions/indicators.
- Do not put a Supabase `service_role` / secret key in either app. Only the publishable key belongs in client configuration.
- Review and test RLS policies before production use. Create the first admin securely as described in `docs/SETUP_SINHALA.md`.

## Folders
- `supabase/schema.sql` — tables, indexes, RLS, RPCs, cleanup function.
- `admin-dashboard/` — static admin dashboard starter.
- `driver-app/` — Flutter driver app starter.
- `docs/SETUP_SINHALA.md` — setup guide in simple Sinhala.
- `assets/` — put your KG BURGERS logo here; see `docs/LOGO_PLACEMENT.md`.
