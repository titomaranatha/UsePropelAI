import axios from "axios";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "./firebaseAdmin.js";
import { getProPrice } from "./pricing.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function appUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  // Vercel sets this automatically for production deployments.
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

function secretKey() {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("PAYSTACK_SECRET_KEY is not set");
  return key;
}

export async function initializePayment(email: string, uid: string) {
  if (!email || !uid) throw new Error("Missing email or uid");

  // The amount is always decided here on the server, never by the browser.
  const price = await getProPrice();
  const amountKobo = Math.round(price.ngn * 100);

  const response = await axios.post(
    "https://api.paystack.co/transaction/initialize",
    {
      email,
      currency: "NGN",
      amount: amountKobo,
      callback_url: `${appUrl()}?payment=success`,
      metadata: {
        uid,
        plan: "Pro",
        usd: price.usd,
        amount_kobo: amountKobo,
        duration_days: price.durationDays,
      },
    },
    {
      headers: {
        Authorization: `Bearer ${secretKey()}`,
        "Content-Type": "application/json",
      },
    }
  );

  return {
    payment_url: response.data.data.authorization_url,
    reference: response.data.data.reference,
    amount_ngn: price.ngn,
    amount_usd: price.usd,
  };
}

export async function verifyPayment(reference: string) {
  const response = await axios.get(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    { headers: { Authorization: `Bearer ${secretKey()}` } }
  );

  const payment = response.data.data;
  const meta = payment.metadata || {};

  if (payment.status !== "success") return { status: payment.status, pro: false };

  const uid = meta.uid;
  if (!uid || meta.plan !== "Pro") throw new Error("Payment is not for a Pro plan");
  if (payment.currency !== "NGN" || payment.amount < Number(meta.amount_kobo || Infinity)) {
    throw new Error("Payment amount does not match the Pro price");
  }

  const durationDays = Number(meta.duration_days) || 30;
  const db = getAdminDb();
  const userRef = db.collection("users").doc(uid);

  const proExpiresAt = await db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists) throw new Error(`User document not found: ${uid}`);
    const user = snap.data()!;

    // The same payment can be verified more than once (page refresh): only credit it once.
    if (user.lastPaymentReference === reference) return user.proExpiresAt as string;

    // Start from the later of now, the end of the paid period and the end of the free trial,
    // so paying early (during the trial or before Pro runs out) loses no days.
    const end = (d?: string) => (d ? new Date(d).getTime() || 0 : 0);
    const start = Math.max(Date.now(), end(user.proExpiresAt), end(user.trialEndsAt));
    const newEnd = new Date(start + durationDays * DAY_MS).toISOString();

    tx.update(userRef, {
      role: "pro",
      proExpiresAt: newEnd,
      lastPaymentReference: reference,
      trialEndsAt: FieldValue.delete(),
    });
    return newEnd;
  });

  return { status: "success", pro: true, proExpiresAt };
}
