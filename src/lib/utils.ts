import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function isProProfile(profile?: { role?: string; isTrialExpired?: boolean } | null) {
  if (!profile) return false;
  if (profile.role === 'admin') return true;
  return profile.role === 'pro' && !profile.isTrialExpired;
}

type AccessProfile = {
  role?: string;
  trialEndsAt?: string | number | null;
  proExpiresAt?: string | number | null;
} | null | undefined;

function toTime(t: string | number) {
  return typeof t === 'number' ? t : new Date(t).getTime();
}

/** When the user's access ends: the paid Pro period if they have paid, otherwise the free trial. */
function accessEnd(profile: AccessProfile): { end: number; kind: 'Trial' | 'Pro' } | null {
  if (!profile) return null;
  if (profile.proExpiresAt) return { end: toTime(profile.proExpiresAt), kind: 'Pro' };
  if (profile.trialEndsAt) return { end: toTime(profile.trialEndsAt), kind: 'Trial' };
  return null;
}

/**
 * True when the user has no access: their free trial or paid Pro period has ended.
 * There is no free plan, so an account with neither a trial nor a paid period
 * (e.g. an old 'free' account) has no access either. Admins always have access.
 */
export function isTrialExpired(profile?: AccessProfile) {
  if (!profile) return false;
  if (profile.role === 'admin') return false;
  const a = accessEnd(profile);
  if (a) return Date.now() > a.end;
  return profile.role !== 'pro';
}

/** Short label for the user's plan: Trial, Pro, Expired or Admin. */
export function planLabel(profile?: AccessProfile & { isTrialExpired?: boolean }) {
  if (!profile) return '';
  if (profile.role === 'admin') return 'Admin';
  if (profile.isTrialExpired ?? isTrialExpired(profile)) return 'Expired';
  if (profile.proExpiresAt) return 'Pro';
  if (profile.trialEndsAt) return 'Trial';
  return profile.role === 'pro' ? 'Pro' : 'Expired';
}

export function getRemainingTrialDays(profile?: AccessProfile) {
  const a = accessEnd(profile);
  if (!a) return { days: 0, text: 'No trial', color: 'text-slate-500' };
  const msRemaining = a.end - Date.now();
  if (msRemaining <= 0) {
    return { days: 0, text: `${a.kind} expired`, color: 'text-rose-600' };
  }
  const days = Math.ceil(msRemaining / (1000 * 60 * 60 * 24));
  const color = days > 7 ? 'text-emerald-600' : 'text-amber-600';
  return { days, text: `${a.kind}: ${days} day${days === 1 ? '' : 's'} left`, color };
}
