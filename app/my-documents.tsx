import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, Alert } from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useAuthContext } from "@/lib/auth-context";
import { useState, useEffect } from "react";
import { getDocuments, type Document } from "@/lib/firestore-service";
import { where } from "firebase/firestore";
import { useRouter } from "expo-router";

const CATEGORY_COLORS: Record<string, string> = {
  notes: "#6366F1", books: "#10B981", papers: "#F59E0B",
};

export default function MyDocumentsScreen() {
  const { user } = useAuthContext();
  const router = useRouter();
  const [docs, setDocs] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.uid) { setLoading(false); return; }
    getDocuments([where("uploadedBy", "==", user.uid)])
      .then(setDocs).catch(console.error).finally(() => setLoading(false));
  }, [user]);

  const totalDownloads = docs.reduce((s, d) => s + (d.downloads || 0), 0);
  const avgRating = docs.length ? (docs.reduce((s, d) => s + (d.rating || 0), 0) / docs.length).toFixed(1) : "—";

  return (
    <ScreenContainer>
      {/* Header */}
      <View className="bg-surface border-b border-border px-4 pt-4 pb-4">
        <View className="flex-row items-center gap-3 mb-4">
          <TouchableOpacity onPress={() => router.back()} className="w-9 h-9 items-center justify-center rounded-full bg-background border border-border">
            <Text className="text-foreground text-base">←</Text>
          </TouchableOpacity>
          <Text className="text-xl font-bold text-foreground">My Documents</Text>
        </View>
        {/* Stats row */}
        <View className="flex-row gap-3">
          {[
            { label: "Uploaded",  value: docs.length,     icon: "📄" },
            { label: "Downloads", value: totalDownloads,  icon: "⬇️" },
            { label: "Avg Rating",value: avgRating,       icon: "⭐" },
          ].map(s => (
            <View key={s.label} className="flex-1 bg-background rounded-xl p-3 border border-border items-center">
              <Text className="text-lg">{s.icon}</Text>
              <Text className="text-lg font-bold text-foreground">{s.value}</Text>
              <Text className="text-xs text-muted">{s.label}</Text>
            </View>
          ))}
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#0a7ea4" />
        </View>
      ) : (
        <FlatList
          data={docs}
          keyExtractor={d => d.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View className="items-center py-20 gap-3">
              <Text className="text-5xl">📭</Text>
              <Text className="text-base font-bold text-foreground">No documents uploaded yet</Text>
              <Text className="text-sm text-muted text-center">Upload study materials to earn coins and help others!</Text>
              <TouchableOpacity className="bg-primary px-6 py-3 rounded-xl mt-2" onPress={() => router.push("/(tabs)/upload")} activeOpacity={0.85}>
                <Text className="text-sm font-bold text-background">Upload Now →</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item }) => {
            const accent = CATEGORY_COLORS[item.category] ?? "#6366F1";
            return (
              <TouchableOpacity
                className="bg-surface rounded-2xl mb-3 border border-border overflow-hidden"
                onPress={() => router.push({ pathname: "/document-detail", params: { id: item.id } })}
                activeOpacity={0.7}
              >
                <View style={{ height: 4, backgroundColor: accent }} />
                <View className="p-4 gap-2">
                  <View className="flex-row items-start justify-between gap-2">
                    <Text className="text-base font-bold text-foreground flex-1" numberOfLines={2}>{item.title}</Text>
                    <View className="rounded-full px-2 py-1" style={{ backgroundColor: accent + "20" }}>
                      <Text className="text-xs font-bold capitalize" style={{ color: accent }}>{item.category}</Text>
                    </View>
                  </View>
                  {!!item.description && <Text className="text-sm text-muted" numberOfLines={2}>{item.description}</Text>}
                  <View className="flex-row items-center justify-between mt-1">
                    <View className="flex-row gap-4">
                      <Text className="text-xs text-muted">⭐ {item.rating?.toFixed(1) ?? "0.0"}</Text>
                      <Text className="text-xs text-muted">⬇️ {item.downloads ?? 0}</Text>
                      <Text className="text-xs text-muted">{item.visibility === "public" ? "🌐" : "🔒"} {item.visibility}</Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </ScreenContainer>
  );
}
