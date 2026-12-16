import axios from "axios";
import { getAdminDb } from "./firebaseAdmin.js";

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

export async function initializePayment(email: string, plan: string, uid: string) {
  const amount = plan === "Pro" ? 10000 : 0;

  const response = await axios.post(
    "https://api.paystack.co/transaction/initialize",
    {
      email,
      currency: "NGN",
      amount: amount * 100,
      callback_url: `${appUrl()}?payment=success`,
      metadata: { uid, plan },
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
  };
}

export async function verifyPayment(reference: string) {
  const response = await axios.get(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    { headers: { Authorization: `Bearer ${secretKey()}` } }
  );

  const paymentData = response.data.data;

  if (paymentData.status === "success") {
    const uid = paymentData.metadata?.uid;
    if (!uid) throw new Error("Payment has no uid in its metadata");

    const userRef = getAdminDb().collection("users").doc(uid);
    const userDoc = await userRef.get();
    if (!userDoc.exists) throw new Error(`User document not found: ${uid}`);

    await userRef.update({ role: "pro" });
  }

  return response.data;
}
