# Field App

Offline-first field workflow for a Venice street portrait photographer.

This repository currently contains a dependency-free PWA prototype for the v1 requirements:

- one-tap encounter flow: pitch, release, contact, story, done
- locally stored pitch gallery and configurable copy in `config/app-content.json`
- bilingual IT/EN subject-facing release content
- independent consent scopes
- adult age gate plus guardian-signature variant
- finger signature canvas and verification photo capture
- contact capture, quote capture, and voice memo retention
- local encounter list with status pipeline
- manual delivery link field
- publish tracker with hard consent-scope warning
- GDPR export and erasure workflow
- offline app shell cache and local queued sync tasks

## Run locally

```bash
python3 -m http.server 4173
```

Open `http://127.0.0.1:4173`.

The service worker and media capture APIs require serving over `localhost`/`127.0.0.1` or HTTPS. Opening `index.html` directly will show the app, but offline caching and some device APIs may not behave the same way.

## Current implementation boundary

The app stores all records in browser `localStorage` for the prototype. PDF generation, transactional email, EU backend sync, encryption-at-rest, biometric lock, production STT, and gallery hosting are represented as queued tasks or manual fields and need native/backend integration before production.

Recommended production direction: Expo React Native plus SQLite/WatermelonDB for offline storage, Supabase EU region for sync/storage/auth, Resend/Postmark for email, server-side PDF generation, and a simple signed-link gallery in Supabase Storage for MVP delivery.
