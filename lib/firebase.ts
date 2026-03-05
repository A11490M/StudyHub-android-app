import { initializeApp, getApps } from "firebase/app";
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

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

// Use AsyncStorage persistence on mobile so login survives app restarts
let auth: any;
if (Platform.OS === "web") {
  auth = getAuth(app);
} else {
  try {
    const ReactNativeAsyncStorage = require("@react-native-async-storage/async-storage").default;
    auth = initializeAuth(app, {
      persistence: getReactNativePersistence(ReactNativeAsyncStorage),
    });
  } catch (_) {
    // Already initialized
    auth = getAuth(app);
  }
}

const db = getFirestore(app);

export { app, auth, db };
