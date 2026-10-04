/**
 * lib/admob.ts
 * All real AdMob IDs for StudyHub (ca-app-pub-4789404978855999~2610936876)
 * No rewarded unit exists yet — Watch Ad uses Interstitial and rewards 1 coin.
 */

import { MobileAds, InterstitialAd, AppOpenAd, BannerAd, BannerAdSize, AdEventType } from "react-native-google-mobile-ads";

export const AD_UNITS = {
  BANNER:       "ca-app-pub-4789404978855999/4781950430",
  INTERSTITIAL: "ca-app-pub-4789404978855999/2850610025",
  APP_OPEN:     "ca-app-pub-4789404978855999/2779291981",
  // No Rewarded unit yet — create one in AdMob console and paste the ID here
  REWARDED:     "ca-app-pub-4789404978855999/9909684843",
};

export const ADMOB_APP_ID = "ca-app-pub-4789404978855999~2610936876";

export const DOWNLOAD_COSTS: Record<string, number> = {
  notes:  6,
  books:  10,
  papers: 8,
};
export const DEFAULT_DOWNLOAD_COST = 6;

export function getCost(category?: string): number {
  if (!category) return DEFAULT_DOWNLOAD_COST;
  return DOWNLOAD_COSTS[category.toLowerCase()] ?? DEFAULT_DOWNLOAD_COST;
}

export { BannerAd, BannerAdSize };

const AD_REQUEST_OPTIONS = { requestNonPersonalizedAdsOnly: true };

// ── Init ──────────────────────────────────────────────────────────────────────
// To see test ads on your own device:
// 1. Run the app once with this code
// 2. Check adb logcat for a line like:
//    "Use RequestConfiguration.Builder().setTestDeviceIds(...)"
//    it shows your device's test ID — paste it in TEST_DEVICE_IDS below
const TEST_DEVICE_IDS: string[] = [
  "3E436AD57E188EF26A45E682B6A4EC99", // Daksh's test device
];

export async function initAdMob() {
  try {
    const { MobileAds, RequestConfiguration } = require("react-native-google-mobile-ads");
    if (TEST_DEVICE_IDS.length > 0) {
      await MobileAds().setRequestConfiguration({
        testDeviceIdentifiers: TEST_DEVICE_IDS,
      } as RequestConfiguration);
    }
    await MobileAds().initialize();
  } catch {}
}

// ── App Open Ad ───────────────────────────────────────────────────────────────
let _appOpenAd: any = null;

export async function loadAppOpenAd() {
  try {
    _appOpenAd = AppOpenAd.createForAdRequest(AD_UNITS.APP_OPEN, AD_REQUEST_OPTIONS);
    await new Promise<void>((resolve) => {
      _appOpenAd.addAdEventListener(AdEventType.LOADED, resolve);
      _appOpenAd.addAdEventListener(AdEventType.ERROR,  resolve);
      _appOpenAd.load();
    });
  } catch {}
}

export async function showAppOpenAd() {
  try {
    if (_appOpenAd?.loaded) { await _appOpenAd.show(); _appOpenAd = null; }
  } catch {}
}

// ── Interstitial Ad ───────────────────────────────────────────────────────────
export async function showInterstitialAd(): Promise<boolean> {
  try {
    const ad = InterstitialAd.createForAdRequest(AD_UNITS.INTERSTITIAL, AD_REQUEST_OPTIONS);
    return await new Promise<boolean>((resolve) => {
      const t = setTimeout(() => resolve(false), 15_000);
      ad.addAdEventListener(AdEventType.LOADED, () => {
        clearTimeout(t);
        ad.show().then(() => resolve(true)).catch(() => resolve(false));
      });
      ad.addAdEventListener(AdEventType.ERROR, () => { clearTimeout(t); resolve(false); });
      ad.load();
    });
  } catch { return false; }
}

// ── "Watch Ad" = Interstitial — rewards 1 coin on close ──────────────────────
// When you create a real Rewarded unit in AdMob, paste the ID in AD_UNITS.REWARDED
// and this function will automatically use it instead.
export async function showRewardedAd(): Promise<number> {
  // If a real Rewarded unit exists, use it
  if (AD_UNITS.REWARDED) {
    try {
      const { RewardedAd, RewardedAdEventType } = require("react-native-google-mobile-ads");
      const ad = RewardedAd.createForAdRequest(AD_UNITS.REWARDED, AD_REQUEST_OPTIONS);
      return await new Promise<number>((resolve) => {
        const t = setTimeout(() => resolve(0), 20_000);
        ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, (reward: any) => {
          clearTimeout(t);
          resolve(Math.min(3, Math.max(1, Math.floor((reward?.amount || 1) / 10) + 1)));
        });
        ad.addAdEventListener(AdEventType.ERROR,  () => { clearTimeout(t); resolve(0); });
        ad.addAdEventListener(AdEventType.CLOSED, () => { clearTimeout(t); resolve(0); });
        ad.load();
      });
    } catch { return 0; }
  }

  // Fallback: use Interstitial — reward 1 coin when ad is closed
  try {
    const ad = InterstitialAd.createForAdRequest(AD_UNITS.INTERSTITIAL, AD_REQUEST_OPTIONS);
    return await new Promise<number>((resolve) => {
      const t = setTimeout(() => resolve(0), 15_000);
      ad.addAdEventListener(AdEventType.LOADED, () => {
        clearTimeout(t);
        // Listen for close BEFORE showing
        ad.addAdEventListener(AdEventType.CLOSED, () => resolve(1));
        ad.show().catch(() => resolve(0));
      });
      ad.addAdEventListener(AdEventType.ERROR, () => { clearTimeout(t); resolve(0); });
      ad.load();
    });
  } catch { return 0; }
}
