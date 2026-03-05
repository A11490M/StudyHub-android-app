import React, { createContext, useContext, useEffect, useState, ReactNode } from "react";
import {
  signInAnonymously,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  User,
} from "firebase/auth";
import { doc, setDoc, getDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "./firebase";
import { initUserCoins } from "./firestore-service";
import { Platform } from "react-native";

// ─── YOUR GOOGLE WEB CLIENT ID ────────────────────────────────────────────────
// Get from console.cloud.google.com → studyhub-v1 → APIs & Services → Credentials
// Copy "Web client (auto created by Google Service)" → Client ID
const GOOGLE_WEB_CLIENT_ID = "947641994578-u8qb4jlaa0cfnbjarl8d44784shd16d6.apps.googleusercontent.com";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  signInWithGoogle: () => Promise<void>;
  signInAsGuest: () => Promise<void>;
  logout: () => Promise<void>;
  error: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) await ensureUserProfile(firebaseUser);
      setUser(firebaseUser);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const ensureUserProfile = async (firebaseUser: User) => {
    try {
      const userRef = doc(db, "users", firebaseUser.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        // Give 10 welcome coins to new users
        await setDoc(userRef, {
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName || "Student",
          email: firebaseUser.email || "",
          photoURL: firebaseUser.photoURL || "",
          isAnonymous: firebaseUser.isAnonymous,
          documentsUploaded: 0,
          groupsJoined: 0,
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error("ensureUserProfile:", err);
    }
  };

  const signInWithGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      if (Platform.OS === "web") {
        // Web: Firebase popup — works perfectly
        const provider = new GoogleAuthProvider();
        provider.addScope("profile");
        provider.addScope("email");
        await signInWithPopup(auth, provider);
        return;
      }

      // Native: use @react-native-google-signin — only works in EAS/production builds
      // In Expo Go this will throw, which is caught below
      const { GoogleSignin, statusCodes } = require("@react-native-google-signin/google-signin");

      GoogleSignin.configure({
        webClientId: GOOGLE_WEB_CLIENT_ID,
        offlineAccess: false,
      });

      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const signInResult = await GoogleSignin.signIn();
      const idToken = signInResult?.data?.idToken ?? signInResult?.idToken;

      if (!idToken) throw new Error("No ID token returned from Google");

      const credential = GoogleAuthProvider.credential(idToken);
      await signInWithCredential(auth, credential);

    } catch (err: any) {
      // Popup cancelled — not a real error
      if (
        err?.code === "auth/popup-closed-by-user" ||
        err?.code === "auth/cancelled-popup-request"
      ) {
        return;
      }

      // User cancelled Google Sign-In dialog
      if (err?.code === "SIGN_IN_CANCELLED" || err?.code === 12501) {
        return;
      }

      // Running in Expo Go — native module not available
      if (
        err?.message?.includes("Native module") ||
        err?.message?.includes("TurboModuleRegistry") ||
        err?.message?.includes("RNGoogleSignin") ||
        err?.message?.includes("Cannot read property")
      ) {
        setError("expo_go_limitation");
        return;
      }

      console.error("Google Sign-In error:", err);
      setError(err?.message || "Google Sign-In failed");
    } finally {
      setLoading(false);
    }
  };

  const signInAsGuest = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await signInAnonymously(auth);
      await ensureUserProfile(result.user);
    } catch (err: any) {
      setError(err?.message || "Guest sign-in failed");
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setError(null);
    try {
      // Also sign out from Google if signed in natively
      if (Platform.OS !== "web") {
        try {
          const { GoogleSignin } = require("@react-native-google-signin/google-signin");
          await GoogleSignin.signOut();
        } catch (_) {}
      }
      await firebaseSignOut(auth);
    } catch (err: any) {
      setError(err?.message || "Logout failed");
      throw err;
    }
  };

  return (
    <AuthContext.Provider value={{
      user, loading,
      isAuthenticated: !!user,
      signInWithGoogle, signInAsGuest, logout, error,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuthContext must be used within AuthProvider");
  return context;
}
