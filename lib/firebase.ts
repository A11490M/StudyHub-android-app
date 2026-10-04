import { initializeApp, getApps, getApp } from "firebase/app";
import { initializeAuth, getReactNativePersistence, getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { Platform } from "react-native";

const firebaseConfig = {
  apiKey: "AIzaSyDo6V5cuVmp1nfQPDcxsFE3KO7kKY6vOMI",
  authDomain: "studyhub-v1.firebaseapp.com",
  projectId: "studyhub-v1",
  storageBucket: "studyhub-v1.firebasestorage.app",
  messagingSenderId: "947641994578",
  appId: "1:947641994578:web:c8e1720564ab46fa62fe8b",
  measurementId: "G-8D6LCBJ347",
};

// Only initialize if not already done (prevents "already exists" crash on reload)
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Initialize auth safely — catches "already initialized" error
let auth: ReturnType<typeof getAuth>;
try {
  if (Platform.OS === "web") {
    auth = getAuth(app);
  } else {
    const AsyncStorage = require("@react-native-async-storage/async-storage").default;
    auth = initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  }
} catch (_) {
  // Already initialized — just get the existing instance
  auth = getAuth(app);
}

const db = getFirestore(app);

export { app, auth, db };

// ✅ THIS EXPORT WAS MISSING — caused "Demo Mode" banner on login screen
export function isFirebaseConfigured(): boolean {
  try {
    return (
      !!firebaseConfig.apiKey &&
      firebaseConfig.apiKey !== "YOUR_API_KEY" &&
      !!firebaseConfig.projectId
    );
  } catch {
    return false;
  }
}
