const { withAndroidManifest } = require("@expo/config-plugins");

// Manually inject AdMob App ID into AndroidManifest.xml
// This replaces the broken react-native-google-mobile-ads config plugin
const withAdMob = (config) => {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults;
    const application = manifest.manifest.application[0];

    if (!application["meta-data"]) {
      application["meta-data"] = [];
    }

    // Remove existing AdMob meta-data if present
    application["meta-data"] = application["meta-data"].filter(
      (item) => item.$?.["android:name"] !== "com.google.android.gms.ads.APPLICATION_ID"
    );

    // Add AdMob App ID
    application["meta-data"].push({
      $: {
        "android:name": "com.google.android.gms.ads.APPLICATION_ID",
        "android:value": "ca-app-pub-4789404978855999~2610936876",
      },
    });

    return config;
  });
};

module.exports = withAdMob;
