/**
 * lib/rate-limit.ts
 *
 * Client-side rate-limit guard backed by Firestore /rateLimits/{uid}.
 * Prevents a single user from spamming uploads, messages, or coin claims.
 *
 * Usage:
 *   const ok = await rateLimit(uid, "upload", 5, 60);  // 5 per minute
 *   if (!ok) { Alert.alert("Slow down", "Too many uploads. Try again soon."); return; }
 */

import {
  doc, getDoc, setDoc, updateDoc, Timestamp,
} from "firebase/firestore";
import { db } from "./firebase";

interface RateLimitDoc {
  counts: Record<string, number[]>; // action → array of timestamps (ms)
}

/**
 * Returns true if the action is allowed, false if rate-limited.
 * @param uid      Firebase user UID
 * @param action   Unique key e.g. "upload", "message", "daily_bonus"
 * @param maxCount Max allowed in the window
 * @param windowSec Window size in seconds
 */
export async function rateLimit(
  uid: string,
  action: string,
  maxCount: number,
  windowSec: number,
): Promise<boolean> {
  if (!uid) return false;

  const ref    = doc(db, "rateLimits", uid);
  const now    = Date.now();
  const cutoff = now - windowSec * 1000;

  try {
    const snap = await getDoc(ref);
    const data: RateLimitDoc = snap.exists()
      ? (snap.data() as RateLimitDoc)
      : { counts: {} };

    const timestamps: number[] = (data.counts[action] ?? [])
      .filter((t) => t > cutoff);

    if (timestamps.length >= maxCount) return false;

    timestamps.push(now);
    data.counts[action] = timestamps;

    if (snap.exists()) {
      await updateDoc(ref, { [`counts.${action}`]: timestamps });
    } else {
      await setDoc(ref, data);
    }
    return true;
  } catch {
    // On error, allow the action (fail open — better UX than blocking legit users)
    return true;
  }
}

/** Convenience wrappers for common actions */
export const rateLimitUpload  = (uid: string) => rateLimit(uid, "upload",       3,  60);  // 3/min
export const rateLimitMessage = (uid: string) => rateLimit(uid, "message",     30,  60);  // 30/min
export const rateLimitJoin    = (uid: string) => rateLimit(uid, "join",         5, 300);  // 5 per 5 min
export const rateLimitBonus   = (uid: string) => rateLimit(uid, "daily_bonus",  1, 86400);// once per day
