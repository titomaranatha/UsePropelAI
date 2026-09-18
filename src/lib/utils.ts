import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function isProProfile(profile?: { role?: string; isTrialExpired?: boolean } | null) {
  if (!profile) return false;
  return profile.role === 'pro' && !profile.isTrialExpired;
}

export function isTrialExpired(profile?: { trialEndsAt?: string | number | null } | null) {
  if (!profile) return false;
  const t = (profile as any).trialEndsAt;
  if (!t) return false;
  const ts = typeof t === 'number' ? t : new Date(t).getTime();
  return Date.now() > ts;
}

export function getRemainingTrialDays(profile?: { trialEndsAt?: string | number | null } | null) {
  if (!profile) return { days: 0, text: 'No trial', color: 'text-slate-500' };
  const t = (profile as any).trialEndsAt;
  if (!t) return { days: 0, text: 'No trial', color: 'text-slate-500' };
  const ts = typeof t === 'number' ? t : new Date(t).getTime();
  const msRemaining = ts - Date.now();
  const daysRemaining = Math.ceil(msRemaining / (1000 * 60 * 60 * 24));
  if (msRemaining <= 0) {
    return { days: 0, text: 'Trial expired', color: 'text-rose-600' };
  }
  if (daysRemaining === 1) {
    return { days: 1, text: '1 day remaining', color: daysRemaining > 7 ? 'text-emerald-600' : 'text-amber-600' };
  }
  // daysRemaining > 1
  const color = daysRemaining > 7 ? 'text-emerald-600' : 'text-amber-600';
  return { days: daysRemaining, text: `${daysRemaining} days remaining`, color };
}
