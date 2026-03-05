import { Platform } from "react-native";

export const ADMOB_APP_ID_ANDROID = "ca-app-pub-4789404978855999~2610936876";
export const ADMOB_APP_ID_IOS     = "ca-app-pub-4789404978855999~2610936876";

export const AD_UNITS = {
  BANNER: Platform.OS === "ios"
    ? "ca-app-pub-4789404978855999/4781950430"
    : "ca-app-pub-4789404978855999/4781950430",

  INTERSTITIAL: Platform.OS === "ios"
    ? "ca-app-pub-4789404978855999/2850610025"
    : "ca-app-pub-4789404978855999/2850610025",
};

let MobileAds: any = null;
let InterstitialAd: any = null;
let AdEventType: any = null;
let BannerAd: any = null;
let BannerAdSize: any = null;

try {
  const pkg = require("react-native-google-mobile-ads");
  MobileAds      = pkg.default;
  InterstitialAd = pkg.InterstitialAd;
  AdEventType    = pkg.AdEventType;
  BannerAd       = pkg.BannerAd;
  BannerAdSize   = pkg.BannerAdSize;
} catch (_) {}

export const isAdMobAvailable = !!MobileAds;
export { BannerAd, BannerAdSize };

export async function initAdMob() {
  if (!MobileAds) return;
  try { await MobileAds().initialize(); } catch (_) {}
}

export async function showInterstitialAd(): Promise<boolean> {
  if (!InterstitialAd || !AdEventType) return false;
  return new Promise((resolve) => {
    try {
      const ad = InterstitialAd.createForAdRequest(AD_UNITS.INTERSTITIAL, {
        requestNonPersonalizedAdsOnly: true,
      });
      const unsubLoaded  = ad.addAdEventListener(AdEventType.LOADED,  () => { ad.show(); });
      const unsubClosed  = ad.addAdEventListener(AdEventType.CLOSED,  () => { unsubLoaded(); unsubClosed(); resolve(true); });
      const unsubError   = ad.addAdEventListener(AdEventType.ERROR,   () => { unsubLoaded(); unsubClosed(); unsubError(); resolve(false); });
      ad.load();
    } catch (_) { resolve(false); }
  });
}
