import { Platform } from "react-native";

// ─── Ad Unit IDs ──────────────────────────────────────────────────────────────
export const AD_UNITS = {
  BANNER:        "ca-app-pub-4789404978855999/4781950430",
  INTERSTITIAL:  "ca-app-pub-4789404978855999/2850610025",
  APP_OPEN:      "ca-app-pub-4789404978855999/2779291981",
  REWARDED:      "ca-app-pub-4789404978855999/2779291981", // use same until you create a rewarded unit
};

export const ADMOB_APP_ID = "ca-app-pub-4789404978855999~2610936876";

// ─── Coin costs per category ──────────────────────────────────────────────────
export const DOWNLOAD_COSTS: Record<string, number> = {
  notes:  6,   // Most common, affordable
  books:  10,  // Full textbooks, highest value
  papers: 8,   // Research papers, medium value
};
export const DEFAULT_DOWNLOAD_COST = 6;

// ─── Lazy-load the package ────────────────────────────────────────────────────
let _pkg: any = null;
function getPkg() {
  if (_pkg) return _pkg;
  try { _pkg = require("react-native-google-mobile-ads"); } catch (_) { _pkg = {}; }
  return _pkg;
}

export const isAdMobAvailable = () => {
  try { require("react-native-google-mobile-ads"); return true; } catch (_) { return false; }
};

// ─── Initialize AdMob ─────────────────────────────────────────────────────────
export async function initAdMob() {
  try {
    const { default: MobileAds } = getPkg();
    if (!MobileAds) return;
    await MobileAds().initialize();
    console.log("[AdMob] Initialized");
  } catch (e) { console.log("[AdMob] Init skipped:", e); }
}

// ─── App Open Ad ──────────────────────────────────────────────────────────────
let appOpenAd: any = null;
let appOpenLoaded = false;

export async function loadAppOpenAd() {
  try {
    const { AppOpenAd, AdEventType } = getPkg();
    if (!AppOpenAd) return;
    appOpenAd = AppOpenAd.createForAdRequest(AD_UNITS.APP_OPEN, {
      requestNonPersonalizedAdsOnly: true,
    });
    appOpenAd.addAdEventListener(AdEventType.LOADED, () => { appOpenLoaded = true; });
    appOpenAd.addAdEventListener(AdEventType.CLOSED, () => { appOpenLoaded = false; loadAppOpenAd(); });
    appOpenAd.addAdEventListener(AdEventType.ERROR,  () => { appOpenLoaded = false; });
    appOpenAd.load();
  } catch (_) {}
}

export async function showAppOpenAd(): Promise<void> {
  try {
    if (appOpenAd && appOpenLoaded) await appOpenAd.show();
  } catch (_) {}
}

// ─── Interstitial Ad (before download) ───────────────────────────────────────
export async function showInterstitialAd(): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const { InterstitialAd, AdEventType } = getPkg();
      if (!InterstitialAd) { resolve(false); return; }
      const ad = InterstitialAd.createForAdRequest(AD_UNITS.INTERSTITIAL, {
        requestNonPersonalizedAdsOnly: true,
      });
      const u1 = ad.addAdEventListener(AdEventType.LOADED,  () => { ad.show(); });
      const u2 = ad.addAdEventListener(AdEventType.CLOSED,  () => { u1(); u2(); u3(); resolve(true); });
      const u3 = ad.addAdEventListener(AdEventType.ERROR,   () => { u1(); u2(); u3(); resolve(false); });
      ad.load();
    } catch (_) { resolve(false); }
  });
}

// ─── Rewarded Ad (watch to earn coins) ───────────────────────────────────────
// Returns coins earned (1-5 random), or 0 if ad not shown
export async function showRewardedAd(): Promise<number> {
  return new Promise((resolve) => {
    try {
      const { RewardedAd, RewardedAdEventType, AdEventType } = getPkg();
      if (!RewardedAd) { resolve(0); return; }
      const ad = RewardedAd.createForAdRequest(AD_UNITS.REWARDED, {
        requestNonPersonalizedAdsOnly: true,
      });
      let rewarded = false;
      const u1 = ad.addAdEventListener(RewardedAdEventType.LOADED, () => { ad.show(); });
      const u2 = ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => { rewarded = true; });
      const u3 = ad.addAdEventListener(AdEventType.CLOSED, () => {
        u1(); u2(); u3(); u4();
        if (rewarded) {
          const coins = Math.floor(Math.random() * 5) + 1; // 1-5 random
          resolve(coins);
        } else {
          resolve(0);
        }
      });
      const u4 = ad.addAdEventListener(AdEventType.ERROR, () => { u1(); u2(); u3(); u4(); resolve(0); });
      ad.load();
    } catch (_) { resolve(0); }
  });
}

// ─── Banner Ad exports ────────────────────────────────────────────────────────
export function getBannerAd() {
  try { return getPkg().BannerAd ?? null; } catch (_) { return null; }
}
export function getBannerAdSize() {
  try { return getPkg().BannerAdSize ?? null; } catch (_) { return null; }
}
