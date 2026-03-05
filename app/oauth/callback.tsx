import { View, Text, ActivityIndicator } from "react-native";
import { useEffect } from "react";
import { useRouter } from "expo-router";

export default function OAuthCallback() {
  const router = useRouter();
  useEffect(() => {
    const t = setTimeout(() => router.replace("/(tabs)"), 1000);
    return () => clearTimeout(t);
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: "#0f172a", alignItems: "center", justifyContent: "center", gap: 16 }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: "#6366f1", alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontSize: 36 }}>📚</Text>
      </View>
      <ActivityIndicator size="large" color="#6366f1" />
      <Text style={{ color: "#94a3b8", fontSize: 16 }}>Signing you in...</Text>
    </View>
  );
}
