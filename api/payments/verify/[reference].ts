import type { ApiRequest, ApiResponse } from "../../_lib/http.js";
import { methodNotAllowed } from "../../_lib/http.js";
import { verifyPayment } from "../../_lib/paystack.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "GET") return methodNotAllowed(res, "GET");

  try {
    const reference = String(req.query.reference || "");
    if (!reference) return res.status(400).json({ error: "Missing reference" });

    return res.status(200).json(await verifyPayment(reference));
  } catch (error: any) {
    console.error("Payment verification error:", error.response?.data || error.message);
    return res.status(500).json({ error: "Verification failed" });
  }
}
