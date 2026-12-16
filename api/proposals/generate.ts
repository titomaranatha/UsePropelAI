import type { ApiRequest, ApiResponse } from "../_lib/http.js";
import { methodNotAllowed } from "../_lib/http.js";
import { generateProposalContent } from "../_lib/proposal.js";

export const config = { maxDuration: 60 };

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");

  try {
    const { data, userName, branding } = req.body || {};
    if (!data) return res.status(400).json({ error: "Missing proposal data" });

    const content = await generateProposalContent(data, userName, branding);
    return res.status(200).json({ content });
  } catch (error: any) {
    console.error("Proposal generation error:", error);
    return res.status(500).json({ error: error.message || "Failed to generate proposal" });
  }
}
