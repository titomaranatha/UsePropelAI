import { GoogleGenAI } from "@google/genai";

type Branding = { logoUrl?: string; brandColor?: string; logoBase64?: string };

function buildProposalPrompt(data: any, userName?: string, branding?: Branding) {
  const brandingContext = branding?.brandColor
    ? `\n    - Primary Brand Color: ${branding.brandColor}`
    : "";

  return `
    Generate a professional freelance project proposal from ${userName || "a freelancer"} to the following client:
    - Client Name: ${data.clientName}
    - Client Company: ${data.clientCompany}
    - Project Type: ${data.projectType}
    - Project Description: ${data.projectDescription}
    - Timeline: ${data.timeline}
    - Budget Range: ${data.budgetRange}
    - Deliverables: ${data.deliverables}
    - Tone: ${data.tone}${brandingContext}
    - Creator Email: ${data.creatorEmail || "Not provided"}
    - Creator Contact Info/Links: ${data.creatorContact || "Not provided"}

    The proposal should be structured with the following sections:
    1. Introduction (From ${userName || "the freelancer"})
    2. Project Overview (Executive Summary)
    3. Scope of Work (Detailed breakdown of what will be done)
    4. Deliverables (List of specific items to be delivered)
    5. Timeline (Key milestones and phase-by-phase breakdown structured specifically in WEEKS, e.g., Week 1, Week 2, Week 3-4 etc., for an easy-to-follow phase breakdown)
    6. Pricing Breakdown (Estimated costs based on the budget range)
    7. Terms & Conditions (Standard freelance terms: 50% upfront, 2 rounds of revisions, ownership upon final payment)
    8. Contact Details & Call to Action (Next steps for the client. Include the Creator Email and Contact Info clearly in an elegant markdown template structure/card if provided so the client can reach back)

    Use professional formatting with Markdown. Make it persuasive and tailored to the ${data.tone} tone.
  `;
}

function buildDemoProposal(data: any, userName?: string) {
  const freelancerName = userName || "Your Team";
  return `# Proposal for ${data.clientCompany || data.clientName}

Hi ${data.clientName || "there"},

Thank you for considering ${freelancerName} for this project. We are excited to support your goals and deliver a polished, outcome-driven solution tailored to your needs.

## Project Overview
This proposal outlines a practical approach for delivering ${data.projectType || "your project"} with a strong focus on clarity, quality, and measurable progress. We will work closely with you to ensure the final result aligns with your vision and business objectives.

## Scope of Work
- Review project goals and requirements
- Deliver a clear implementation plan
- Create and refine the core deliverables
- Provide a polished handoff with recommendations for next steps

## Deliverables
- ${data.deliverables || "A high-quality, launch-ready solution"}
- Clear communication throughout the engagement
- Timeline-based progress updates

## Timeline
- Week 1: Discovery and planning
- Week 2: Delivery of the first milestone
- Week 3-4: Refinement and final delivery

## Pricing Breakdown
Based on the requested scope and timeline, the estimated investment is aligned to your budget range of ${data.budgetRange || "to be discussed"}.

## Terms & Conditions
- 50% upfront to start the engagement
- Up to 2 rounds of revisions included
- Final delivery and ownership transfer upon completion of payment

## Contact Details
Please reach out if you would like to move forward. We would be happy to discuss the next step and tailor the proposal further to your preferred approach.

Email: ${data.creatorEmail || "hello@propelai.demo"}
Contact: ${data.creatorContact || "Available on request"}
`;
}

export async function generateProposalContent(data: any, userName?: string, branding?: Branding) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return buildDemoProposal(data, userName);

  const ai = new GoogleGenAI({ apiKey });
  const parts: any[] = [{ text: buildProposalPrompt(data, userName, branding) }];

  if (branding?.logoBase64) {
    parts.push({
      inlineData: {
        data: branding.logoBase64.split(",")[1] || branding.logoBase64,
        mimeType: "image/png",
      },
    });
  }

  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
    contents: [{ parts }],
  });

  return response.text || "Failed to generate proposal.";
}
