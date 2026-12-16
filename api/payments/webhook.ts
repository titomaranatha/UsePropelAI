import type { ApiRequest, ApiResponse } from "../_lib/http.js";

export default function handler(req: ApiRequest, res: ApiResponse) {
  console.log("Webhook received:", req.body);
  res.status(200).end();
}
