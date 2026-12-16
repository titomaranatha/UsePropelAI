// Local development server. On Vercel this file is not used: the functions in
// /api are deployed as serverless functions and the built frontend is served statically.
import express, { type Request, type Response } from "express";
import dotenv from "dotenv";

import generateProposal from "./api/proposals/generate.js";
import initializePayment from "./api/payments/initialize.js";
import verifyPayment from "./api/payments/verify/[reference].js";
import paymentPrice from "./api/payments/price.js";
import paymentWebhook from "./api/payments/webhook.js";
import health from "./api/health.js";

dotenv.config({ path: [".env.local", ".env"] });

type Handler = (req: any, res: any) => unknown;

// Express keeps route params in req.params; Vercel puts them in req.query.
const route = (handler: Handler) => (req: Request, res: Response) =>
  handler(Object.assign(req, { query: { ...req.query, ...req.params } }), res);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: "10mb" }));

  app.all("/api/proposals/generate", route(generateProposal));
  app.all("/api/payments/initialize", route(initializePayment));
  app.all("/api/payments/verify/:reference", route(verifyPayment));
  app.all("/api/payments/price", route(paymentPrice));
  app.all("/api/payments/webhook", route(paymentWebhook));
  app.all("/api/health", route(health));

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
    app.get("*", (_req, res) => {
      res.sendFile("dist/index.html", { root: "." });
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
