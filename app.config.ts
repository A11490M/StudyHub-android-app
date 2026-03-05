import "./scripts/load-env.js";
import type { ExpoConfig } from "expo/config";

const APP_NAME   = "StudyHub";
const APP_SLUG   = "study-app-mobile";
const BUNDLE_ID  = "com.studyhub.app";
const SCHEME     = "studyhub";

const GOOGLE_WEB_CLIENT_ID = "947641994578-u8qb4jlaa0cfnbjarl8d44784shd16d6.apps.googleusercontent.com";

const ADMOB_APP_ID = "ca-app-pub-4789404978855999~2610936876";

const config: ExpoConfig = {
  name: APP_NAME,
  slug: APP_SLUG,
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: SCHEME,
  userInterfaceStyle: "dark",
  newArchEnabled: true,

  ios: {
    supportsTablet: true,
    bundleIdentifier: BUNDLE_ID,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
    googleServicesFile: "./GoogleService-Info.plist",
  },

  android: {
    adaptiveIcon: {
      backgroundColor: "#0f172a",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    edgeToEdgeEnabled: true,
    package: BUNDLE_ID,
    googleServicesFile: "./google-services.json",
    permissions: [
      "android.permission.INTERNET",
      "android.permission.POST_NOTIFICATIONS",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
    ],
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [{ scheme: SCHEME, host: "*" }],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },

  web: {
    bundler: "metro",
    output: "static",
    favicon: "./assets/images/favicon.png",
  },

  plugins: [
    "expo-router",
    "expo-web-browser",
    [
      "react-native-google-mobile-ads",
      {
        androidAppId: "ca-app-pub-4789404978855999~2610936876",
        iosAppId: "ca-app-pub-4789404978855999~2610936876",
      },
    ],
    [
      "@react-native-google-signin/google-signin",
      {
        iosUrlScheme: "com.googleusercontent.apps.947641994578-u8qb4jlaa0cfnbjarl8d44784shd16d6",
      },
    ],
    [
      "expo-audio",
      { microphonePermission: "Allow $(PRODUCT_NAME) to access your microphone." },
    ],
    [
      "expo-video",
      { supportsBackgroundPlayback: true, supportsPictureInPicture: true },
    ],
    [
      "expo-splash-screen",
      {
        image: "./assets/images/splash-icon.png",
        imageWidth: 200,
        resizeMode: "contain",
        backgroundColor: "#0f172a",
        dark: { backgroundColor: "#0f172a" },
      },
    ],
    [
      "expo-build-properties",
      {
        android: {
          buildArchs: ["armeabi-v7a", "arm64-v8a"],
          minSdkVersion: 24,
          targetSdkVersion: 34,
          compileSdkVersion: 34,
        },
        ios: {
          deploymentTarget: "15.1",
        },
      },
    ],
  ],

  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },

  extra: {
    eas: {
      projectId: "c3f52ba0-bc14-40c5-9660-3e21ab575b8a",
    },
  },
};

export default config;
