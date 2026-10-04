const { withAndroidManifest } = require("@expo/config-plugins");

// Injects AdMob App ID and adds tools:replace to resolve duplicate conflict
// with react-native-google-mobile-ads which also injects this value
const withAdMob = (config) => {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults;
    const application = manifest.manifest.application[0];

    // Ensure tools namespace is declared on manifest root
    if (!manifest.manifest.$) manifest.manifest.$ = {};
    manifest.manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";

    if (!application["meta-data"]) application["meta-data"] = [];

    // Remove any existing AdMob meta-data entries
    application["meta-data"] = application["meta-data"].filter(
      (item) => item.$?.["android:name"] !== "com.google.android.gms.ads.APPLICATION_ID"
    );

    // Add AdMob App ID with tools:replace to override the empty value from the package
    application["meta-data"].push({
      $: {
        "android:name": "com.google.android.gms.ads.APPLICATION_ID",
        "android:value": "ca-app-pub-4789404978855999~2610936876",
        "tools:replace": "android:value",
      },
    });

    return config;
  });
};

module.exports = withAdMob;
