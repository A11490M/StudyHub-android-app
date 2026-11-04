import { View, Text, FlatList, TouchableOpacity, ActivityIndicator } from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useAuthContext } from "@/lib/auth-context";
import { useState, useEffect } from "react";
import { getUserGroups, getUserWorkspaces, type Group, type Workspace } from "@/lib/firestore-service";
import { useRouter } from "expo-router";

export default function MyGroupsScreen() {
  const { user } = useAuthContext();
  const router = useRouter();
  const [groups, setGroups] = useState<Group[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"groups" | "workspaces">("groups");

  useEffect(() => {
    if (!user?.uid) { setLoading(false); return; }
    Promise.all([getUserGroups(user.uid), getUserWorkspaces(user.uid)])
      .then(([g, w]) => { setGroups(g); setWorkspaces(w); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <ScreenContainer>
      {/* Header */}
      <View className="bg-surface border-b border-border px-4 pt-4 pb-4">
        <View className="flex-row items-center gap-3 mb-4">
          <TouchableOpacity onPress={() => router.back()} className="w-9 h-9 items-center justify-center rounded-full bg-background border border-border">
            <Text className="text-foreground text-base">←</Text>
          </TouchableOpacity>
          <Text className="text-xl font-bold text-foreground">My Community</Text>
        </View>
        {/* Stats */}
        <View className="flex-row gap-3 mb-3">
          {[
            { label: "Groups",     value: groups.length,     icon: "👥" },
            { label: "Workspaces", value: workspaces.length, icon: "🏢" },
          ].map(s => (
            <View key={s.label} className="flex-1 bg-background rounded-xl p-3 border border-border items-center">
              <Text className="text-lg">{s.icon}</Text>
              <Text className="text-lg font-bold text-foreground">{s.value}</Text>
              <Text className="text-xs text-muted">{s.label}</Text>
            </View>
          ))}
        </View>
        {/* Tabs */}
        <View className="flex-row bg-background rounded-xl p-1 border border-border">
          {([{ key: "groups", label: "Groups", icon: "👥" }, { key: "workspaces", label: "Workspaces", icon: "🏢" }] as const).map(tab => (
            <TouchableOpacity
              key={tab.key}
              className={`flex-1 py-2 rounded-lg items-center flex-row justify-center gap-2 ${activeTab === tab.key ? "bg-primary" : ""}`}
              onPress={() => setActiveTab(tab.key)} activeOpacity={0.8}
            >
              <Text className="text-base">{tab.icon}</Text>
              <Text className={`text-sm font-bold ${activeTab === tab.key ? "text-background" : "text-muted"}`}>{tab.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center"><ActivityIndicator size="large" color="#0a7ea4" /></View>
      ) : (
        <FlatList
          data={activeTab === "groups" ? groups : workspaces}
          keyExtractor={i => i.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View className="items-center py-20 gap-3">
              <Text className="text-5xl">{activeTab === "groups" ? "👥" : "🏢"}</Text>
              <Text className="text-base font-bold text-foreground">No {activeTab} yet</Text>
              <Text className="text-sm text-muted text-center">Join or create {activeTab} from the Student Corner!</Text>
              <TouchableOpacity className="bg-primary px-6 py-3 rounded-xl mt-2" onPress={() => router.push("/(tabs)/student-corner")} activeOpacity={0.85}>
                <Text className="text-sm font-bold text-background">Go to Student Corner →</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item }) => (
            <View className="bg-surface rounded-2xl mb-3 border border-border p-4">
              <View className="flex-row items-start gap-3">
                <View className={`w-12 h-12 rounded-xl items-center justify-center ${activeTab === "groups" ? "bg-success/10" : "bg-primary/10"}`}>
                  <Text className="text-2xl">{activeTab === "groups" ? "👥" : "🏢"}</Text>
                </View>
                <View className="flex-1">
                  <Text className="text-base font-bold text-foreground">{item.name}</Text>
                  {!!item.description && <Text className="text-sm text-muted mt-0.5" numberOfLines={2}>{item.description}</Text>}
                  <View className="flex-row gap-3 mt-2">
                    <Text className="text-xs text-muted">👤 {item.memberCount} members</Text>
                    <Text className="text-xs text-muted">By {item.createdByName}</Text>
                  </View>
                </View>
              </View>
            </View>
          )}
        />
      )}
    </ScreenContainer>
  );
}
