import { readFileSync, existsSync } from "fs";
import { cert, getApps, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

// The Firestore database the web app uses (see firebase-applet-config.json).
const FIRESTORE_DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID || "ai-studio-2b0f3228-cd44-40e2-a1f5-056e429efa58";

function loadServiceAccount(): ServiceAccount {
  // On Vercel: paste the whole service-account JSON into FIREBASE_SERVICE_ACCOUNT.
  const fromEnv = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (fromEnv) return JSON.parse(fromEnv);

  // Locally: fall back to serviceAccountKey.json in the project root (git-ignored).
  const file = "serviceAccountKey.json";
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));

  throw new Error(
    "Firebase Admin credentials missing: set FIREBASE_SERVICE_ACCOUNT or add serviceAccountKey.json"
  );
}

export function getAdminDb() {
  const app = getApps()[0] ?? initializeApp({ credential: cert(loadServiceAccount()) });
  return getFirestore(app, FIRESTORE_DATABASE_ID);
}
