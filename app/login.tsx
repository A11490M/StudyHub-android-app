import {
  View, Text, ScrollView, ActivityIndicator, Alert, Pressable, Platform
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useAuthContext } from "@/lib/auth-context";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";

// Detect if running inside Expo Go (no native modules available)
const isExpoGo = typeof __DEV__ !== "undefined" && __DEV__ &&
  (() => { try { require("expo-modules-core").NativeModulesProxy?.ExpoUpdates?.runtimeVersion === undefined; return true; } catch { return false; } })();

export default function LoginScreen() {
  const { isAuthenticated, loading, signInWithGoogle, signInAsGuest, error } = useAuthContext();
  const router = useRouter();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated && !loading) router.replace("/(tabs)");
  }, [isAuthenticated, loading]);

  useEffect(() => {
    if (!error || !loading) {
      if (error === "expo_go_limitation") {
        Alert.alert(
          "Google Sign-In",
          "Google Sign-In is not available in Expo Go.\n\nOptions:\n• Use Guest login now (all features work!)\n• Install the published APK for full Google login",
          [{ text: "OK" }]
        );
      } else if (error && error !== "") {
        Alert.alert("Sign-In Error", error);
      }
    }
  }, [error]);

  const handleGoogleSignIn = async () => {
    try {
      setGoogleLoading(true);
      await signInWithGoogle();
    } catch (_) {}
    finally { setGoogleLoading(false); }
  };

  const handleGuestSignIn = async () => {
    try {
      setGuestLoading(true);
      await signInAsGuest();
    } catch (_) {
      Alert.alert("Error", "Failed to sign in as guest. Please try again.");
    } finally { setGuestLoading(false); }
  };

  if (loading && !googleLoading && !guestLoading) {
    return (
      <ScreenContainer style={{ backgroundColor: "#0f172a", alignItems: "center", justifyContent: "center" }}>
        <View style={{ alignItems: "center", gap: 16 }}>
          <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: "#6366f1", alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontSize: 44 }}>📚</Text>
          </View>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={{ color: "#94a3b8", fontSize: 14 }}>Loading StudyHub...</Text>
        </View>
        <View style={{ position: "absolute", bottom: 32, alignItems: "center" }}>
          <Text style={{ fontSize: 13, color: "#334155" }}>Made with ❤️ by Aniket</Text>
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
        <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 28, paddingBottom: 80 }}>

          {/* Logo */}
          <View style={{ alignItems: "center", gap: 16 }}>
            <View style={{
              width: 100, height: 100, borderRadius: 50, backgroundColor: "#6366f1",
              alignItems: "center", justifyContent: "center",
              shadowColor: "#6366f1", shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.5, shadowRadius: 20,
            }}>
              <Text style={{ fontSize: 50 }}>📚</Text>
            </View>
            <Text style={{ fontSize: 36, fontWeight: "800", color: "#f1f5f9", textAlign: "center" }}>StudyHub</Text>
            <Text style={{ fontSize: 16, color: "#94a3b8", textAlign: "center", lineHeight: 24 }}>
              Connect with peers, share knowledge{"\n"}and grow together
            </Text>
          </View>

          {/* Features */}
          <View style={{ gap: 14, backgroundColor: "#1e293b", borderRadius: 20, padding: 20, borderWidth: 1, borderColor: "#334155" }}>
            {[
              { icon: "📖", title: "Study Materials", desc: "Browse notes, books, and research papers" },
              { icon: "👥", title: "Study Groups & Chat", desc: "Real-time group chats for studying" },
              { icon: "🔐", title: "Secure Sharing", desc: "Password-protect files and groups" },
              { icon: "⭐", title: "Rate & Discover", desc: "Find the best-rated content" },
            ].map((f, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                <Text style={{ fontSize: 22 }}>{f.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: "600", color: "#f1f5f9" }}>{f.title}</Text>
                  <Text style={{ fontSize: 13, color: "#64748b", marginTop: 2 }}>{f.desc}</Text>
                </View>
              </View>
            ))}
          </View>

          {/* Buttons */}
          <View style={{ gap: 12 }}>
            {/* Google */}
            <Pressable
              style={({ pressed }) => ({
                backgroundColor: pressed ? "#e2e8f0" : "#f8fafc",
                borderRadius: 14, paddingVertical: 16,
                flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12,
                borderWidth: 1, borderColor: "#e2e8f0",
                opacity: googleLoading ? 0.7 : 1,
              })}
              onPress={handleGoogleSignIn}
              disabled={googleLoading || guestLoading}
            >
              {googleLoading
                ? <ActivityIndicator color="#6366f1" size="small" />
                : <Text style={{ fontSize: 20 }}>🔵</Text>
              }
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#1e293b" }}>
                {googleLoading ? "Signing in..." : "Continue with Google"}
              </Text>
            </Pressable>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: "#334155" }} />
              <Text style={{ color: "#475569", fontSize: 13 }}>or</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: "#334155" }} />
            </View>

            {/* Guest */}
            <Pressable
              style={({ pressed }) => ({
                borderRadius: 14, paddingVertical: 16,
                flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
                borderWidth: 1.5, borderColor: pressed ? "#6366f1" : "#334155",
                opacity: guestLoading ? 0.7 : 1,
              })}
              onPress={handleGuestSignIn}
              disabled={googleLoading || guestLoading}
            >
              {guestLoading
                ? <ActivityIndicator color="#94a3b8" size="small" />
                : <Text style={{ fontSize: 18 }}>👤</Text>
              }
              <Text style={{ fontSize: 16, fontWeight: "600", color: "#94a3b8" }}>
                {guestLoading ? "Signing in..." : "Continue as Guest"}
              </Text>
            </Pressable>

            {Platform.OS === "web" && (
              <Text style={{ fontSize: 12, color: "#475569", textAlign: "center" }}>
                💡 Google Sign-In opens a secure popup
              </Text>
            )}
          </View>

          <Text style={{ fontSize: 12, color: "#475569", textAlign: "center" }}>
            By signing in, you agree to our Terms of Service and Privacy Policy
          </Text>
        </View>
      </ScrollView>

      {/* Footer branding */}
      <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, paddingBottom: 24, alignItems: "center", gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 24, height: 1, backgroundColor: "#334155" }} />
          <Text style={{ fontSize: 13, color: "#475569" }}>Made with ❤️ by Aniket</Text>
          <View style={{ width: 24, height: 1, backgroundColor: "#334155" }} />
        </View>
        <Text style={{ fontSize: 11, color: "#334155" }}>StudyHub v1.0</Text>
      </View>
    </ScreenContainer>
  );
}
