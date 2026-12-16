import type { ApiRequest, ApiResponse } from "../_lib/http.js";
import { methodNotAllowed } from "../_lib/http.js";
import { initializePayment } from "../_lib/paystack.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");

  try {
    const { email, plan, uid } = req.body || {};
    return res.status(200).json(await initializePayment(email, plan, uid));
  } catch (error: any) {
    console.error("Paystack error:", error.response?.data || error.message);
    return res.status(500).json({ error: "Failed to initialize Paystack payment" });
  }
}
