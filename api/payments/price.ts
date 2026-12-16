import type { ApiRequest, ApiResponse } from "../_lib/http.js";
import { getProPrice } from "../_lib/pricing.js";

export default async function handler(_req: ApiRequest, res: ApiResponse) {
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  return res.status(200).json(await getProPrice());
}
