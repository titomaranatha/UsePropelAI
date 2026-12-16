// Pro plan pricing: a USD price charged in Naira at the current exchange rate.
//
// Environment variables (all optional):
//   PRO_PRICE_USD      Price of Pro in US dollars (default 3)
//   PRO_DURATION_DAYS  Days of Pro access per payment (default 30)
//   PRO_PRICE_NGN      Fixed Naira price; set this to skip the live exchange rate
//   USD_NGN_RATE       Backup USD->NGN rate if the live rate can't be fetched (default 1500)

export const TRIAL_DAYS = 15;

export interface ProPrice {
  usd: number;
  ngn: number;
  rate: number;
  durationDays: number;
  rateSource: "fixed" | "live" | "fallback";
}

const RATE_CACHE_MS = 6 * 60 * 60 * 1000;
let cachedRate: { rate: number; at: number } | null = null;

function numberEnv(name: string, fallback: number) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

async function fetchLiveRate(): Promise<number | null> {
  if (cachedRate && Date.now() - cachedRate.at < RATE_CACHE_MS) return cachedRate.rate;
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const body: any = await res.json();
    const rate = Number(body?.rates?.NGN);
    if (!Number.isFinite(rate) || rate <= 0) return null;
    cachedRate = { rate, at: Date.now() };
    return rate;
  } catch {
    return null;
  }
}

export async function getProPrice(): Promise<ProPrice> {
  const usd = numberEnv("PRO_PRICE_USD", 3);
  const durationDays = numberEnv("PRO_DURATION_DAYS", 30);

  const fixedNgn = numberEnv("PRO_PRICE_NGN", 0);
  if (fixedNgn > 0) {
    return { usd, ngn: fixedNgn, rate: fixedNgn / usd, durationDays, rateSource: "fixed" };
  }

  const live = await fetchLiveRate();
  const rate = live ?? numberEnv("USD_NGN_RATE", 1500);
  // Round up to the nearest ₦50 so the price looks clean.
  const ngn = Math.ceil((usd * rate) / 50) * 50;
  return { usd, ngn, rate, durationDays, rateSource: live ? "live" : "fallback" };
}
