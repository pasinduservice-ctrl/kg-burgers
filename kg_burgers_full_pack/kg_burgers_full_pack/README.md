# KG BURGERS Driver Tracking System — Source Pack

This is a starter source project for the KG BURGERS fleet workflow. It includes a Supabase schema with row-level security, a lightweight admin web dashboard scaffold, and a Flutter driver app scaffold.

## Important status
- Source code only: Android APK/AAB and iOS IPA are **not** built in this ZIP.
- Background location requires real-device testing and platform permission setup. A 10-second interval is a target; Android/iOS may throttle updates.
- Drivers must be told when tracking is active. The app shows an active-duty status and uses OS location permissions/indicators.
- Do not put a Supabase `service_role` / secret key in either app. Only the publishable key belongs in client configuration.
- Review and test RLS policies before production use. Create the first admin securely and deploy the `create-driver` Edge Function as described in `docs/SETUP_SINHALA.md`.

## Folders
- `supabase/schema.sql` — tables, indexes, RLS, RPCs, cleanup function.
- `admin-dashboard/` — admin login, driver creation through the protected Edge Function, driver edit/activate/deactivate, vehicle assignment, and delivery creation.
- `supabase/functions/create-driver/index.ts` — admin-only Edge Function source for creating Auth + profile + driver records.
- `driver-app/` — Flutter driver app starter.
- `docs/SETUP_SINHALA.md` — setup guide in simple Sinhala.
- `assets/` — put your KG BURGERS logo here; see `docs/LOGO_PLACEMENT.md`.
