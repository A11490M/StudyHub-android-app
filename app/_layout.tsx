import "@/global.css";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";
import { Platform, BackHandler, Alert, View, ActivityIndicator, Text } from "react-native";
import { ThemeProvider } from "@/lib/theme-provider";
import { SafeAreaProvider, initialWindowMetrics } from "react-native-safe-area-context";
import type { EdgeInsets, Rect } from "react-native-safe-area-context";
import { AuthProvider, useAuthContext } from "@/lib/auth-context";

const DEFAULT_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
const DEFAULT_FRAME:  Rect       = { x: 0, y: 0, width: 0, height: 0 };

// ── Auth guard ──────────────────────────────────────────────────────────────
function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuthContext();
  const segments = useSegments();
  const router   = useRouter();

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === "(tabs)";
    const onLogin     = segments[0] === "login";
    const onOAuth     = segments[0] === "oauth";
    const onCoinStore = segments[0] === "coin-store";

    if (!user && (inAuthGroup || onCoinStore)) {
      router.replace("/login");
    } else if (user && (onLogin || onOAuth)) {
      router.replace("/(tabs)");
    }
  }, [user, loading, segments]);

  // Show splash while Firebase resolves auth — prevents flash to home screen
  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: "#0f172a", alignItems: "center", justifyContent: "center", gap: 20 }}>
        <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: "#6366f1", alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 44 }}>📚</Text>
        </View>
        <ActivityIndicator size="large" color="#6366f1" />
        <Text style={{ color: "#475569", fontSize: 14 }}>Loading StudyHub...</Text>
      </View>
    );
  }

  return <>{children}</>;
}

// ── Back button ─────────────────────────────────────────────────────────────
function BackHandlerWrapper({ children }: { children: React.ReactNode }) {
  const segments = useSegments();

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const onBackPress = () => {
      if (segments[0] === "(tabs)") {
        Alert.alert(
          "Exit StudyHub?",
          "Are you sure you want to exit?",
          [
            { text: "Stay", style: "cancel" },
            { text: "Exit", style: "destructive", onPress: () => BackHandler.exitApp() },
          ],
          { cancelable: true }
        );
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener("hardwareBackPress", onBackPress);
    return () => sub.remove();
  }, [segments]);

  return <>{children}</>;
}

export default function RootLayout() {
  const providerInitialMetrics = useMemo(() => {
    const metrics = initialWindowMetrics ?? { insets: DEFAULT_INSETS, frame: DEFAULT_FRAME };
    return {
      ...metrics,
      insets: {
        ...metrics.insets,
        top:    Math.max(metrics.insets.top, 16),
        bottom: Math.max(metrics.insets.bottom, 12),
      },
    };
  }, []);

  return (
    <ThemeProvider>
      <SafeAreaProvider initialMetrics={providerInitialMetrics}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <AuthProvider>
            <AuthGuard>
              <BackHandlerWrapper>
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="login" />
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="oauth/callback" />
                  <Stack.Screen name="coin-store" />
                </Stack>
                <StatusBar style="auto" />
              </BackHandlerWrapper>
            </AuthGuard>
          </AuthProvider>
        </GestureHandlerRootView>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}
