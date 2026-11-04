// Stub — Manus runtime removed. No longer needed for Firebase-based app.
import { Platform } from "react-native";
import type { Metrics } from "react-native-safe-area-context";

export function initManusRuntime(): void {
  // No-op: Manus container communication removed
}

export function subscribeSafeAreaInsets(callback: (metrics: Metrics) => void): () => void {
  // No-op on non-web or without Manus container
  return () => {};
}
