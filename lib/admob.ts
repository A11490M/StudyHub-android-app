// AdMob stub — ads will be integrated via a WebView-based approach
// or re-added once a compatible native package is found
// All ad unit IDs preserved for future use

export const AD_UNITS = {
  BANNER:       "ca-app-pub-4789404978855999/4781950430",
  INTERSTITIAL: "ca-app-pub-4789404978855999/2850610025",
  APP_OPEN:     "ca-app-pub-4789404978855999/2779291981",
  REWARDED:     "ca-app-pub-4789404978855999/2779291981",
};

export const ADMOB_APP_ID = "ca-app-pub-4789404978855999~2610936876";

// ─── Coin costs per category ──────────────────────────────────────────────────
export const DOWNLOAD_COSTS: Record<string, number> = {
  notes:  6,
  books:  10,
  papers: 8,
};
export const DEFAULT_DOWNLOAD_COST = 6;

export const isAdMobAvailable = () => false;
export const getBannerAd = () => null;
export const getBannerAdSize = () => null;

export async function initAdMob() {}
export async function loadAppOpenAd() {}
export async function showAppOpenAd() {}

export async function showInterstitialAd(): Promise<boolean> {
  return false;
}

// Returns coins earned (1-5 random) — simulated until real ads restored
export async function showRewardedAd(): Promise<number> {
  return 0;
}
