// AdMob service — ads stubbed until AdMob review is complete
// Rewarded ad simulates a 2s video then awards coins

export const AD_UNITS = {
  BANNER:       "ca-app-pub-4789404978855999/4781950430",
  INTERSTITIAL: "ca-app-pub-4789404978855999/2850610025",
  APP_OPEN:     "ca-app-pub-4789404978855999/2779291981",
  REWARDED:     "ca-app-pub-4789404978855999/9876543210",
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

export const isAdMobAvailable = () => false;
export const getBannerAd      = () => null;
export const getBannerAdSize  = () => null;

export async function initAdMob()     {}
export async function loadAppOpenAd() {}
export async function showAppOpenAd() {}

export async function showInterstitialAd(): Promise<boolean> {
  return false;
}

// Simulates rewarded ad — returns 1-3 coins
// Once AdMob approves your app replace the body with real rewarded ad logic
export async function showRewardedAd(): Promise<number> {
  await new Promise(r => setTimeout(r, 2000)); // simulate watching 2s ad
  const rewards = [1, 1, 2, 2, 3];
  return rewards[Math.floor(Math.random() * rewards.length)];
}
