import { ScrollView, Text, View, Pressable } from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useAuthContext } from "@/lib/auth-context";
import { useState, useEffect } from "react";
import { getPublicDocuments, getAllGroups, getUserProfile, formatTimeAgo, formatFileSize, type Document, type Group } from "@/lib/firestore-service";
import { useRouter } from "expo-router";

export default function HomeScreen() {
  const { user } = useAuthContext();
  const router = useRouter();
  const [recentDocs, setRecentDocs] = useState<Document[]>([]);
  const [activeGroups, setActiveGroups] = useState<Group[]>([]);
  const [uploadsCount, setUploadsCount] = useState(0);
  const [groupsCount, setGroupsCount] = useState(0);

  useEffect(() => {
    const load = async () => {
      try {
        const [docs, groups] = await Promise.all([
          getPublicDocuments(),
          getAllGroups(),
        ]);
        setRecentDocs(docs.slice(0, 4));
        setActiveGroups(groups.slice(0, 3));
      } catch (err) {
        console.error("Home load error:", err);
      }
    };
    load();
  }, []);

  // Load user stats from Firestore (Firebase user object doesn't have these)
  useEffect(() => {
    if (!user || user.isAnonymous) return;
    getUserProfile(user.uid).then((profile) => {
      if (profile) {
        setUploadsCount(profile.documentsUploaded || 0);
        setGroupsCount(profile.groupsJoined || 0);
      }
    });
  }, [user?.uid]);

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  };

  return (
    <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={{ padding: 20, gap: 24, paddingBottom: 32 }}>

          {/* Header */}
          <View style={{ backgroundColor: "#1e293b", borderRadius: 20, padding: 20, borderWidth: 1, borderColor: "#334155" }}>
            <Text style={{ fontSize: 14, color: "#64748b", marginBottom: 4 }}>{greeting()},</Text>
            <Text style={{ fontSize: 22, fontWeight: "800", color: "#f1f5f9" }}>
              {user?.displayName || "Student"} 👋
            </Text>
            <Text style={{ fontSize: 14, color: "#64748b", marginTop: 4 }}>
              {user?.isAnonymous ? "Exploring StudyHub as guest" : "Welcome back to StudyHub"}
            </Text>
            <View style={{ flexDirection: "row", gap: 16, marginTop: 16 }}>
              {[
                { label: "Uploads", value: uploadsCount, icon: "⬆️" },
                { label: "Groups", value: groupsCount, icon: "👥" },
              ].map((stat) => (
                <View key={stat.label} style={{ flex: 1, backgroundColor: "#0f172a", borderRadius: 12, padding: 14, alignItems: "center", gap: 4 }}>
                  <Text style={{ fontSize: 22 }}>{stat.icon}</Text>
                  <Text style={{ fontSize: 20, fontWeight: "800", color: "#f1f5f9" }}>{stat.value}</Text>
                  <Text style={{ fontSize: 12, color: "#64748b" }}>{stat.label}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Quick Actions */}
          <View style={{ gap: 12 }}>
            <Text style={{ fontSize: 18, fontWeight: "700", color: "#f1f5f9" }}>Quick Actions</Text>
            <View style={{ flexDirection: "row", gap: 12 }}>
              {[
                { icon: "📚", label: "Library", color: "#3b82f6", tab: "/(tabs)/library" },
                { icon: "👥", label: "Groups", color: "#10b981", tab: "/(tabs)/student-corner" },
                { icon: "⬆️", label: "Upload", color: "#f59e0b", tab: "/(tabs)/upload" },
                { icon: "👤", label: "Profile", color: "#8b5cf6", tab: "/(tabs)/profile" },
              ].map((action) => (
                <Pressable
                  key={action.label}
                  style={({ pressed }) => ({
                    flex: 1, backgroundColor: action.color + (pressed ? "44" : "22"),
                    borderRadius: 14, padding: 14, alignItems: "center", gap: 8,
                    borderWidth: 1, borderColor: action.color + "44",
                  })}
                  onPress={() => router.push(action.tab as any)}
                >
                  <Text style={{ fontSize: 24 }}>{action.icon}</Text>
                  <Text style={{ fontSize: 11, fontWeight: "600", color: action.color, textAlign: "center" }}>{action.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Recent Documents */}
          <View style={{ gap: 14 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 18, fontWeight: "700", color: "#f1f5f9" }}>Recent Materials</Text>
              <Pressable onPress={() => router.push("/(tabs)/library" as any)}>
                <Text style={{ fontSize: 14, color: "#6366f1", fontWeight: "600" }}>View All →</Text>
              </Pressable>
            </View>
            {recentDocs.length === 0 ? (
              <View style={{ backgroundColor: "#1e293b", borderRadius: 14, padding: 20, alignItems: "center", borderWidth: 1, borderColor: "#334155" }}>
                <Text style={{ fontSize: 32 }}>📭</Text>
                <Text style={{ color: "#64748b", marginTop: 8, fontSize: 14 }}>No documents yet — be the first to upload!</Text>
              </View>
            ) : recentDocs.map((doc) => (
              <Pressable
                key={doc.id}
                style={({ pressed }) => ({ backgroundColor: pressed ? "#263548" : "#1e293b", borderRadius: 14, padding: 14, flexDirection: "row", gap: 12, alignItems: "center", borderWidth: 1, borderColor: "#334155" })}
                onPress={() => router.push("/(tabs)/library" as any)}
              >
                <View style={{ width: 42, height: 42, borderRadius: 10, backgroundColor: "#6366f122", alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontSize: 22 }}>
                    {doc.category === "notes" ? "📝" : doc.category === "books" ? "📗" : "📄"}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: "#f1f5f9" }} numberOfLines={1}>{doc.title}</Text>
                  <Text style={{ fontSize: 12, color: "#64748b" }}>
                    {doc.subject} • ⭐ {doc.rating?.toFixed(1) || "0.0"} • ↓ {doc.downloads || 0} • {formatFileSize(doc.fileSize)}
                  </Text>
                </View>
                <Text style={{ fontSize: 12, color: "#475569" }}>{formatTimeAgo(doc.createdAt)}</Text>
              </Pressable>
            ))}
          </View>

          {/* Active Groups */}
          <View style={{ gap: 14 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 18, fontWeight: "700", color: "#f1f5f9" }}>Active Groups</Text>
              <Pressable onPress={() => router.push("/(tabs)/student-corner" as any)}>
                <Text style={{ fontSize: 14, color: "#6366f1", fontWeight: "600" }}>View All →</Text>
              </Pressable>
            </View>
            {activeGroups.length === 0 ? (
              <View style={{ backgroundColor: "#1e293b", borderRadius: 14, padding: 20, alignItems: "center", borderWidth: 1, borderColor: "#334155" }}>
                <Text style={{ fontSize: 32 }}>👥</Text>
                <Text style={{ color: "#64748b", marginTop: 8, fontSize: 14 }}>No groups yet — create one!</Text>
              </View>
            ) : activeGroups.map((group) => (
              <Pressable
                key={group.id}
                style={({ pressed }) => ({ backgroundColor: pressed ? "#263548" : "#1e293b", borderRadius: 14, padding: 14, flexDirection: "row", gap: 12, alignItems: "center", borderWidth: 1, borderColor: "#334155" })}
                onPress={() => router.push("/(tabs)/student-corner" as any)}
              >
                <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: "#10b98122", alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontSize: 22 }}>👥</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: "#f1f5f9", flex: 1 }} numberOfLines={1}>{group.name}</Text>
                    {group.isPasswordProtected && <Text style={{ fontSize: 12 }}>🔐</Text>}
                  </View>
                  <Text style={{ fontSize: 12, color: "#64748b" }}>
                    {group.subject} • {group.memberCount} members • {formatTimeAgo(group.lastActivity)}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>

          {/* Made with love footer */}
          <View style={{ alignItems: "center", paddingTop: 8 }}>
            <Text style={{ fontSize: 12, color: "#334155" }}>Made with ❤️ by Aniket</Text>
          </View>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}
