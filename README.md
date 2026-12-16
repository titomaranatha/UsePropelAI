# PropelAI

Generate professional, client-ready proposals in minutes with AI (Google Gemini).

- **Frontend:** React + Vite + Tailwind, built to static files in `dist/`.
- **Backend:** Vercel serverless functions in [`api/`](api):
  - `POST /api/proposals/generate`: calls Gemini through the `@google/genai` SDK
  - `GET /api/payments/price`: current Pro price in USD and NGN
  - `POST /api/payments/initialize`, `GET /api/payments/verify/:reference`, `POST /api/payments/webhook`: Paystack
  - `GET /api/health`
- **Auth & data:** Firebase Auth + Firestore (client), Firebase Admin (server, for upgrading users to Pro).

All secrets (Gemini, Paystack, Firebase Admin) are used only inside the serverless functions and never reach the browser.

## Deploy to Vercel

1. In Vercel, click **Add New → Project** and import this GitHub repository.
   The settings are picked up from `vercel.json` (framework: Vite, output: `dist`).
2. Under **Environment Variables**, add:

   | Name | Value |
   | --- | --- |
   | `GEMINI_API_KEY` | Your Gemini API key ([get one here](https://aistudio.google.com/apikey)) |
   | `PAYSTACK_SECRET_KEY` | Your Paystack secret key |
   | `FIREBASE_SERVICE_ACCOUNT` | The full contents of your Firebase service-account JSON file (Firebase console → Project settings → Service accounts → Generate new private key) |
   | `PRO_PRICE_NGN` | *(optional)* Fixed Naira price for Pro. If unset, $3 is converted at the live exchange rate. |
   | `USD_NGN_RATE` | *(optional)* Backup exchange rate if the live rate can't be fetched (default 1500). |
   | `APP_URL` | *(optional)* Your site URL, e.g. `https://your-app.vercel.app`. Defaults to the Vercel production domain. |

3. Click **Deploy**.
4. In the Firebase console → **Authentication → Settings → Authorized domains**, add your Vercel domain
   (e.g. `your-app.vercel.app` and any custom domain) so sign-in works.
5. In Paystack, set the webhook URL to `https://<your-domain>/api/payments/webhook` if you use webhooks.

If `GEMINI_API_KEY` is missing, the app still works but returns a demo proposal instead of calling Gemini.

## Pricing

- There is no free plan. Every new account gets a **15-day free trial** of Pro.
- After that, Pro costs **$3 for 30 days**, charged in Naira through Paystack at the current
  USD→NGN rate (rounded up to the nearest ₦50). Paying again, or paying during the trial, adds 30 days after the current period ends.
- When the trial or paid period ends, the user must pay to keep creating proposals.
- Change the price or length with `PRO_PRICE_USD`, `PRO_PRICE_NGN` and `PRO_DURATION_DAYS`.
- The price is calculated on the server, so it can't be changed from the browser.

## Firestore rules

After changing `firestore.rules`, publish them: Firebase console → Firestore Database →
Rules → paste the file's contents → **Publish** (or `firebase deploy --only firestore:rules`).

## Run locally

**Prerequisites:** Node.js 20+

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the values
   (or put your Firebase service-account file at `./serviceAccountKey.json`).
3. `npm run dev` and open http://localhost:3000

Alternatively, with the Vercel CLI: `vercel dev`.

## Scripts

- `npm run dev`: local dev server (Express + Vite, same `/api` handlers as Vercel)
- `npm run build`: production build of the frontend into `dist/`
- `npm run lint`: TypeScript type check
