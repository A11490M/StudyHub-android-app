import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import {
  GoogleAuthProvider,
  signInWithCredential,
  signOut,
  onAuthStateChanged,
  User,
  signInAnonymously,
} from "firebase/auth";
import { auth, isFirebaseConfigured } from "./firebase";

const WEB_CLIENT_ID =
  "947641994578-u8qb4jlaa0cfnbjarl8d44784shd16d6.apps.googleusercontent.com";

// Safe lazy import of Google Sign-In native module
function getGoogleSignin() {
  try {
    const mod = require("@react-native-google-signin/google-signin");
    return mod ?? null;
  } catch {
    return null;
  }
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  signInWithGoogle: () => Promise<void>;
  signInAsGuest: () => Promise<void>;
  logout: () => Promise<void>;
  error: string | null;
}

// Provide safe defaults so the context is never undefined
const defaultContext: AuthContextType = {
  user: null,
  loading: true,
  isAuthenticated: false,
  signInWithGoogle: async () => {},
  signInAsGuest: async () => {},
  logout: async () => {},
  error: null,
};

const AuthContext = createContext<AuthContextType>(defaultContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Configure Google Sign-In on mount
    try {
      const gsignin = getGoogleSignin();
      if (gsignin?.GoogleSignin) {
        gsignin.GoogleSignin.configure({ webClientId: WEB_CLIENT_ID });
      }
    } catch {}

    // Safety timeout — if Firebase auth state never fires, unblock the UI
    const timeoutId = setTimeout(() => {
      setLoading(false);
    }, 6000);

    let unsubscribe = () => {};
    try {
      unsubscribe = onAuthStateChanged(auth, (currentUser) => {
        clearTimeout(timeoutId);
        setUser(currentUser);
        setLoading(false);
        setError(null);
      });
    } catch (err) {
      // Firebase not available — unblock immediately
      clearTimeout(timeoutId);
      setLoading(false);
    }

    return () => {
      clearTimeout(timeoutId);
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = async () => {
    try {
      setError(null);

      if (!isFirebaseConfigured()) {
        throw new Error("Firebase is not configured.");
      }

      const gsignin = getGoogleSignin();
      if (!gsignin?.GoogleSignin) {
        throw new Error("Google Sign-In module not available on this device.");
      }

      const { GoogleSignin, statusCodes } = gsignin;

      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const userInfo = await GoogleSignin.signIn();

      // Handle both old and new SDK response shapes
      const idToken =
        userInfo?.data?.idToken ??
        userInfo?.idToken ??
        null;

      if (!idToken) throw new Error("No ID token received from Google.");

      const credential = GoogleAuthProvider.credential(idToken);
      const result = await signInWithCredential(auth, credential);
      setUser(result.user);
    } catch (err: any) {
      try {
        const gsignin = getGoogleSignin();
        const statusCodes = gsignin?.statusCodes;
        if (statusCodes && err?.code === statusCodes.SIGN_IN_CANCELLED) {
          return; // User cancelled — not an error
        }
      } catch {}
      const msg = err instanceof Error ? err.message : "Google Sign-In failed";
      setError(msg);
      throw err;
    }
  };

  const signInAsGuest = async () => {
    try {
      setError(null);
      if (!isFirebaseConfigured()) {
        throw new Error("Firebase not configured. Cannot sign in as guest.");
      }
      const result = await signInAnonymously(auth);
      setUser(result.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Guest sign-in failed";
      setError(msg);
      throw err;
    }
  };

  const logout = async () => {
    try {
      setError(null);
      try {
        const gsignin = getGoogleSignin();
        if (gsignin?.GoogleSignin) {
          await gsignin.GoogleSignin.signOut();
        }
      } catch {}
      await signOut(auth);
      setUser(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Logout failed";
      setError(msg);
      throw err;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: !!user,
        signInWithGoogle,
        signInAsGuest,
        logout,
        error,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// No longer throws — returns safe defaults if used outside provider
export function useAuthContext(): AuthContextType {
  return useContext(AuthContext);
}
