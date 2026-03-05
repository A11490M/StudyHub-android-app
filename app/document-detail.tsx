// This screen is kept for deep-link compatibility but document details
// are now handled inline in the Library tab (no Modal/navigation issues)
// Redirects to library tab automatically
import { View, Text, ActivityIndicator } from "react-native";
import { useEffect } from "react";
import { useRouter, useLocalSearchParams } from "expo-router";

export default function DocumentDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();

  useEffect(() => {
    // Redirect to library where the document detail is shown inline
    router.replace("/(tabs)/library");
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: "#0f172a", alignItems: "center", justifyContent: "center", gap: 12 }}>
      <ActivityIndicator size="large" color="#6366f1" />
      <Text style={{ color: "#94a3b8", fontSize: 15 }}>Opening library...</Text>
    </View>
  );
}
