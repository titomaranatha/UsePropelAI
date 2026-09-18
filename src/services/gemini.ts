import { ProposalData } from "../types";

export async function generateProposal(
  data: ProposalData, 
  userName?: string, 
  branding?: { logoUrl?: string; brandColor?: string; logoBase64?: string }
): Promise<string> {
  const response = await fetch("/api/proposals/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      data,
      userName,
      branding,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || "Failed to generate proposal.");
  }

  const result = await response.json();
  return result.content || "Failed to generate proposal.";
}
