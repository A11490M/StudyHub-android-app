import {
  View, Text, TouchableOpacity, ScrollView,
  ActivityIndicator, Alert, StatusBar
} from "react-native";
import { useAuthContext } from "@/lib/auth-context";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { isFirebaseConfigured } from "@/lib/firebase";
import { SafeAreaView } from "react-native-safe-area-context";

export default function LoginScreen() {
  const router = useRouter();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);

  // Null-safe: if context isn't ready yet, default to safe values
  const authCtx = useAuthContext();
  const isAuthenticated = authCtx?.isAuthenticated ?? false;
  const loading = authCtx?.loading ?? true;
  const signInWithGoogle = authCtx?.signInWithGoogle ?? null;
  const signInAsGuest = authCtx?.signInAsGuest ?? null;
  const error = authCtx?.error ?? null;

  let firebaseConfigured = false;
  try {
    firebaseConfigured = isFirebaseConfigured();
  } catch {
    firebaseConfigured = false;
  }

  useEffect(() => {
    if (!loading && isAuthenticated) {
      router.replace("/(tabs)");
    }
  }, [isAuthenticated, loading]);

  useEffect(() => {
    if (error) Alert.alert("Sign-In Error", error);
  }, [error]);

  const handleGoogle = async () => {
    if (googleLoading || !signInWithGoogle) return;
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch {
      // error shown via useEffect
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGuest = async () => {
    if (guestLoading || !signInAsGuest) return;
    setGuestLoading(true);
    try {
      await signInAsGuest();
    } catch {
      Alert.alert("Error", "Failed to sign in as guest. Please try again.");
    } finally {
      setGuestLoading(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#0F172A", alignItems: "center", justifyContent: "center" }}>
        <StatusBar barStyle="light-content" backgroundColor="#0F172A" />
        <ActivityIndicator size="large" color="#6366F1" />
        <Text style={{ color: "#94A3B8", marginTop: 16, fontSize: 15 }}>Loading StudyHub...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0F172A" }}>
      <StatusBar barStyle="light-content" backgroundColor="#0F172A" />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flex: 1, paddingHorizontal: 28, paddingTop: 40, paddingBottom: 32, minHeight: 580 }}>

          {/* Accent bar */}
          <View style={{ height: 3, width: 48, backgroundColor: "#6366F1", borderRadius: 2, marginBottom: 44 }} />

          {/* Hero */}
          <View style={{ flex: 1, justifyContent: "center", gap: 28 }}>
            <View style={{ gap: 12 }}>
              <View style={{ width: 72, height: 72, backgroundColor: "#6366F1", borderRadius: 20, alignItems: "center", justifyContent: "center", elevation: 12 }}>
                <Text style={{ fontSize: 36 }}>📚</Text>
              </View>
              <View style={{ marginTop: 8 }}>
                <Text style={{ fontSize: 44, fontWeight: "800", color: "#F8FAFC", letterSpacing: -1.5, lineHeight: 52 }}>Study</Text>
                <Text style={{ fontSize: 44, fontWeight: "800", color: "#6366F1", letterSpacing: -1.5, lineHeight: 52 }}>Hub</Text>
              </View>
              <Text style={{ fontSize: 15, color: "#94A3B8", lineHeight: 24, maxWidth: 280 }}>
                Your campus knowledge network — share notes, access resources, grow together.
              </Text>
            </View>

            {/* Pills */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {[
                { icon: "📝", label: "Notes" },
                { icon: "📄", label: "Papers" },
                { icon: "📗", label: "Books" },
                { icon: "👥", label: "Groups" },
              ].map((f) => (
                <View
                  key={f.label}
                  style={{
                    flexDirection: "row", alignItems: "center", gap: 6,
                    backgroundColor: "#1E293B", paddingHorizontal: 14,
                    paddingVertical: 8, borderRadius: 100,
                    borderWidth: 1, borderColor: "#334155",
                  }}
                >
                  <Text style={{ fontSize: 14 }}>{f.icon}</Text>
                  <Text style={{ fontSize: 13, color: "#CBD5E1", fontWeight: "600" }}>{f.label}</Text>
                </View>
              ))}
            </View>

            {/* Stats */}
            <View style={{ flexDirection: "row", gap: 10 }}>
              {[
                { value: "10K+", label: "Documents" },
                { value: "5K+", label: "Students" },
                { value: "Free", label: "To Join" },
              ].map((s) => (
                <View
                  key={s.label}
                  style={{
                    flex: 1, alignItems: "center", backgroundColor: "#1E293B",
                    borderRadius: 14, paddingVertical: 14,
                    borderWidth: 1, borderColor: "#334155",
                  }}
                >
                  <Text style={{ fontSize: 18, fontWeight: "800", color: "#F8FAFC" }}>{s.value}</Text>
                  <Text style={{ fontSize: 11, color: "#64748B", marginTop: 2 }}>{s.label}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Buttons */}
          <View style={{ gap: 12, paddingTop: 28 }}>
            {!firebaseConfigured && (
              <View style={{ backgroundColor: "#1C1107", borderWidth: 1, borderColor: "#78350F", borderRadius: 14, padding: 14 }}>
                <Text style={{ color: "#FCD34D", fontSize: 13, fontWeight: "700" }}>⚠️ Demo Mode</Text>
                <Text style={{ color: "#94A3B8", fontSize: 12, marginTop: 4 }}>Firebase not configured. Cloud features won't work.</Text>
              </View>
            )}

            {firebaseConfigured && signInWithGoogle && (
              <TouchableOpacity
                style={{
                  backgroundColor: "#FFFFFF", borderRadius: 16, paddingVertical: 18,
                  flexDirection: "row", alignItems: "center", justifyContent: "center",
                  gap: 12, opacity: googleLoading ? 0.7 : 1, elevation: 4,
                }}
                onPress={handleGoogle}
                activeOpacity={0.85}
                disabled={googleLoading || guestLoading}
              >
                {googleLoading
                  ? <ActivityIndicator color="#0F172A" size="small" />
                  : <Text style={{ fontSize: 20 }}>🔵</Text>
                }
                <Text style={{ fontSize: 16, fontWeight: "700", color: "#0F172A" }}>
                  {googleLoading ? "Signing in..." : "Continue with Google"}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={{
                backgroundColor: "#6366F1", borderRadius: 16, paddingVertical: 18,
                alignItems: "center", justifyContent: "center",
                opacity: guestLoading ? 0.7 : 1, elevation: 6,
              }}
              onPress={handleGuest}
              activeOpacity={0.85}
              disabled={googleLoading || guestLoading}
            >
              {guestLoading
                ? <ActivityIndicator color="#FFFFFF" size="small" />
                : <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>Explore as Guest →</Text>
              }
            </TouchableOpacity>

            <Text style={{ textAlign: "center", fontSize: 11, color: "#475569", marginTop: 4 }}>
              By continuing, you agree to our Terms & Privacy Policy
            </Text>
          </View>

        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
