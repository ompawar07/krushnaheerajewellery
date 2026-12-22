# KrushnaHeera Jewellery — E-Commerce Platform & Android App

Luxury Indian gold, silver, diamond, and artificial jewellery platform featuring **manual daily market rate control**, **automatic net-weight price calculation**, **AI Personalized Jewellery Stylist**, **live camera & photo Virtual Try-On**, **protected Admin Dashboard**, **offline store billing**, and a connected **Kotlin + Jetpack Compose Android app**.

## Business Contacts
- **Business Name:** KrushnaHeera Jewellery
- **Owners:** Satish Pawar & Sampat Dhanawade
- **Contact Numbers:** `9960208681`, `7038529092`

## Architecture
- **Web Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4.
- **Server / API:** Express (`server.ts`) exposing `/api/health`, `/api/ai/recommend`, `/api/ai/tryon-analyze`, `/api/ai/stylist-recommend`, and `/api/ai/agent` using server-side `GEMINI_API_KEY` (`gemini-helium`).
- **Face & Hand Tracking:** On-device MediaPipe FaceLandmarker & HandLandmarker + transparent studio cutout rendering. Face photos are processed locally / transiently (`store: false`) and never persisted to Firestore.
- **Backend & Database:** Firebase Authentication (Google Sign-In) + Cloud Firestore (`celtic-link-7n96h`, database `ai-studio-krushnaheerajewe-ccc2cfa8-70ce-458f-a938-899ab7360ff7`).
- **Android App (`/android-app`):** Kotlin, Jetpack Compose, Material 3 sharing the same Firestore database.

## Environment Variables (`.env`)
See `.env.example` — never commit real secrets:
- `GEMINI_API_KEY`: Server-side Gemini API key (configured via Secrets panel).
- `APP_URL`: Deployed application URL.

## Firestore Collections
`admins`, `users`, `categories`, `metalRates`, `products`, `orders`, `orderItems`, `inventory`, `reviews`, `offers`, `offlineSales`, `settings`, `enquiries`.

## First-Time Admin Setup
1. Click **Sign In** in the top navigation and sign in with the authorized super-admin Google account (`ompawar20424@gmail.com`).
2. Open **Account → Admin Panel**.
3. Click **Initialize Starter Data** once to populate daily market rates, 24 categories, offers, settings, and starter products into Firestore.
4. Enter live daily 24K/22K/18K gold and silver rates under **Daily Market Rates**.

## Security Rules & Review
Hardened rules enforcing default-deny, strict schema validation, PII isolation, owner-scoped queries, and immutable order snapshots live in `/firestore.rules`. Review `firestore.rules` and `firestore.rules.test.ts` carefully before sharing broadly.

## Development & Production Commands
```bash
npm install
npm run dev      # development server (Express + Vite on port 3000)
npm run lint     # TypeScript type-check (tsc --noEmit)
npm run build    # production Vite build to dist/
npm start        # production Express server (node server.ts)
```

## Backup Recommendations
- Push source code regularly to a **private GitHub repository** (never commit `.env` or release keystores).
- Use **Admin Dashboard → Sales Reports → Export CSV Report** regularly to back up online and offline sales records.
- For Android setup and APK/AAB generation, see `/android-app/ANDROID_BUILD_GUIDE.md`.
