import { useEffect, useState } from 'react';

export interface ProPrice {
  usd: number;
  ngn: number;
  durationDays: number;
}

// Shown until the server answers; the server decides the real amount charged.
const DEFAULT_PRICE: ProPrice = { usd: 3, ngn: 0, durationDays: 30 };
let pricePromise: Promise<ProPrice> | null = null;

function loadPrice() {
  pricePromise ??= fetch('/api/payments/price')
    .then((r) => (r.ok ? r.json() : DEFAULT_PRICE))
    .catch(() => DEFAULT_PRICE);
  return pricePromise;
}

export function useProPrice() {
  const [price, setPrice] = useState<ProPrice>(DEFAULT_PRICE);
  useEffect(() => {
    let active = true;
    loadPrice().then((p) => active && setPrice(p));
    return () => { active = false; };
  }, []);
  return price;
}

export function formatNaira(ngn: number) {
  return ngn > 0 ? `₦${ngn.toLocaleString('en-NG')}` : '';
}
