import express from "express";
import { createServer as createViteServer } from "vite";
import axios from "axios";
import dotenv from "dotenv";
import crypto from "crypto";
import path from "path";
import { adminDb } from "./firebase-admin";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

function buildProposalPrompt(data: any, userName?: string, branding?: { logoUrl?: string; brandColor?: string; logoBase64?: string }) {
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

// Helper to generate Bybit signature
function generateBybitSignature(parameters: string, secret: string, timestamp: string, apiKey: string, recvWindow: string) {
  return crypto
    .createHmac("sha256", secret)
    .update(timestamp + apiKey + recvWindow + parameters)
    .digest("hex");
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(express.json());

  // Paystack Integration
  app.post("/api/payments/initialize", async (req, res) => {
    const { email, plan, uid } = req.body;

    const amount = plan === "Pro" ? 10000 : 0;

    try {
      const secretKey = process.env.PAYSTACK_SECRET_KEY;

      if (!secretKey) {
        throw new Error("Paystack secret key missing");
      }

      const response = await axios.post(
        "https://api.paystack.co/transaction/initialize",
        {
          email,
          currency: "NGN",
          amount: amount * 100,
          callback_url: `${process.env.APP_URL || "http://localhost:3000"}?payment=success`,
          metadata: {
            uid,
            plan,
          },
        },
        {
          headers: {
            Authorization: `Bearer ${secretKey}`,
            "Content-Type": "application/json",
          },
        }
      );

      res.json({
        payment_url: response.data.data.authorization_url,
        reference: response.data.data.reference,
      });
    } catch (error: any) {
      console.error("Paystack error:", error.response?.data || error.message);

      res.status(500).json({
        error: "Failed to initialize Paystack payment",
      });
    }
  });

  app.get("/api/payments/verify/:reference", async (req, res) => {
    try {
      const { reference } = req.params;

      const response = await axios.get(
        `https://api.paystack.co/transaction/verify/${reference}`,
        {
          headers: {
            Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          },
        }
      );

      const paymentData = response.data.data;
      console.log(paymentData.metadata);

      if (paymentData.status === "success") {
        const uid = paymentData.metadata.uid;

        const userRef = adminDb.collection("users").doc(uid);

        const userDoc = await userRef.get();

        console.log("UID:", uid);
        console.log("EXISTS:", userDoc.exists);

        if (!userDoc.exists) {
          throw new Error(`User document not found: ${uid}`);
        }

        await userRef.update({
          role: "pro",
        });
      }

      res.json(response.data);
    } catch (error: any) {
      console.error(error);
      res.status(500).json({
        error: "Verification failed",
      });
    }
  });

  app.post("/api/payments/webhook", async (req, res) => {
    console.log("Webhook received:", req.body);

    res.sendStatus(200);
  });

  app.post("/api/proposals/generate", async (req, res) => {
    try {
      const { data, userName, branding } = req.body || {};

      if (!data) {
        return res.status(400).json({ error: "Missing proposal data" });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.json({ content: buildDemoProposal(data, userName) });
      }

      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const prompt = buildProposalPrompt(data, userName, branding);
      const parts: any[] = [{ text: prompt }];

      if (branding?.logoBase64) {
        parts.push({
          inlineData: {
            data: branding.logoBase64.split(",")[1] || branding.logoBase64,
            mimeType: "image/png",
          },
        });
      }

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [{ parts }],
      });

      return res.json({ content: response.text || "Failed to generate proposal." });
    } catch (error: any) {
      console.error("Proposal generation error:", error);
      return res.status(500).json({ error: error.message || "Failed to generate proposal" });
    }
  });

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
    app.get("*", (req, res) => {
      res.sendFile("dist/index.html", { root: "." });
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
