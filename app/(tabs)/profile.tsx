import {
  View, Text, TouchableOpacity, ScrollView, ActivityIndicator, Alert, Modal
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuthContext } from "@/lib/auth-context";
import { useState, useCallback } from "react";
import { getUserProfile } from "@/lib/firestore-service";
import { useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { checkIsAdmin } from "@/lib/admin-service";

export default function ProfileScreen() {
  const { user, logout } = useAuthContext();
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [adminOk, setAdminOk] = useState(false);
  const [notifModal, setNotifModal] = useState(false);
  const [aboutModal, setAboutModal] = useState(false);
  const router = useRouter();

  const loadProfile = useCallback(async () => {
    if (!user?.uid) { setLoading(false); return; }
    try {
      const [p, adminStatus] = await Promise.all([
        getUserProfile(user.uid),
        checkIsAdmin(user.uid),
      ]);
      setProfile(p);
      setAdminOk(adminStatus);
    } catch (e: any) {
      console.error("Profile load error:", e);
    } finally { setLoading(false); }
  }, [user]);

  useFocusEffect(useCallback(() => { loadProfile(); }, [loadProfile]));

  const handleLogout = () => Alert.alert("Logout", "Are you sure you want to log out?", [
    { text: "Cancel", style: "cancel" },
    { text: "Logout", style: "destructive", onPress: async () => {
      try { await logout(); router.dismissAll(); router.replace("/login"); } catch {}
    }},
  ]);

  if (loading) {
    return <ScreenContainer className="items-center justify-center"><ActivityIndicator size="large" color="#0a7ea4" /></ScreenContainer>;
  }

  const name  = profile?.name || user?.displayName || "Student";
  const email = user?.email || (user?.isAnonymous ? "Guest Account" : "No email");
  const coins = profile?.coins ?? 0;
  const uploads = profile?.documentsUploaded ?? 0;
  const groups  = profile?.groupsJoined ?? 0;

  return (
    <ScreenContainer>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>

        {/* ── Profile Header ── */}
        <View className="bg-surface border-b border-border px-4 pt-4 pb-6">
          <Text className="text-xl font-bold text-foreground mb-4">Profile</Text>
          <View className="flex-row items-center gap-4 mb-4">
            <View className="w-16 h-16 bg-primary rounded-full items-center justify-center">
              <Text className="text-3xl">👤</Text>
            </View>
            <View className="flex-1">
              <Text className="text-lg font-bold text-foreground">{name}</Text>
              <Text className="text-sm text-muted mt-0.5">{email}</Text>
            </View>
          </View>

          <View className="flex-row gap-3">
            <TouchableOpacity className="flex-1 bg-background rounded-xl p-3 border border-border items-center" onPress={() => router.push("/my-documents")} activeOpacity={0.75}>
              <Text className="text-lg">📄</Text>
              <Text className="text-lg font-bold text-foreground">{uploads}</Text>
              <Text className="text-xs text-muted">Uploads</Text>
              <Text className="text-xs text-primary mt-0.5">View →</Text>
            </TouchableOpacity>
            <TouchableOpacity className="flex-1 bg-background rounded-xl p-3 border border-border items-center" onPress={() => router.push("/my-groups")} activeOpacity={0.75}>
              <Text className="text-lg">👥</Text>
              <Text className="text-lg font-bold text-foreground">{groups}</Text>
              <Text className="text-xs text-muted">Groups</Text>
              <Text className="text-xs text-primary mt-0.5">View →</Text>
            </TouchableOpacity>
            <TouchableOpacity className="flex-1 bg-background rounded-xl p-3 border border-border items-center" onPress={() => router.push("/coin-centre")} activeOpacity={0.75}>
              <Text className="text-lg">🪙</Text>
              <Text className="text-lg font-bold text-foreground">{coins}</Text>
              <Text className="text-xs text-muted">Coins</Text>
              <Text className="text-xs text-warning mt-0.5">Manage →</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View className="px-4 gap-4 mt-4">

          {/* Coin Centre Banner */}
          <TouchableOpacity className="bg-warning/10 border border-warning/20 rounded-2xl p-4 flex-row items-center gap-4" onPress={() => router.push("/coin-centre")} activeOpacity={0.8}>
            <View className="w-14 h-14 bg-warning/20 rounded-xl items-center justify-center">
              <Text className="text-3xl">🪙</Text>
            </View>
            <View className="flex-1">
              <Text className="text-base font-bold text-foreground">Coin Centre</Text>
              <Text className="text-sm text-muted mt-0.5">Balance · Earn · Buy · History</Text>
              <View className="flex-row gap-1 mt-2 flex-wrap">
                {["Daily +5🪙", "Watch Ad", "Buy Packs", "History"].map(t => (
                  <View key={t} className="bg-warning/20 px-2 py-0.5 rounded-full">
                    <Text className="text-xs font-semibold text-warning">{t}</Text>
                  </View>
                ))}
              </View>
            </View>
            <Text className="text-muted text-xl">›</Text>
          </TouchableOpacity>

          {/* Settings */}
          <View className="bg-surface rounded-2xl border border-border overflow-hidden">
            <Text className="text-xs font-bold text-muted uppercase tracking-widest px-4 pt-4 pb-2">Settings</Text>
            {[
              { icon: "✏️", label: "Edit Profile",       onPress: () => Alert.alert("Coming Soon", "Profile editing is coming in the next update.") },
              { icon: "🔔", label: "Notifications",      onPress: () => setNotifModal(true) },
              { icon: "🔒", label: "Privacy & Security", onPress: () => Alert.alert("Privacy & Security", "Your data is stored securely in Firebase. We never share your personal information.") },
            ].map((item, i) => (
              <TouchableOpacity key={item.label} className={`flex-row items-center justify-between px-4 py-4 ${i > 0 ? "border-t border-border" : ""}`} onPress={item.onPress} activeOpacity={0.7}>
                <View className="flex-row items-center gap-3">
                  <Text className="text-lg">{item.icon}</Text>
                  <Text className="text-base text-foreground font-medium">{item.label}</Text>
                </View>
                <Text className="text-muted text-xl">›</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* About */}
          <View className="bg-surface rounded-2xl border border-border overflow-hidden">
            <Text className="text-xs font-bold text-muted uppercase tracking-widest px-4 pt-4 pb-2">About</Text>
            {[
              { icon: "ℹ️", label: "About StudyHub",  onPress: () => setAboutModal(true) },
              { icon: "📋", label: "Terms of Service", onPress: () => Alert.alert("Terms of Service", "By using StudyHub, you agree to use the platform responsibly.") },
              { icon: "🛡️", label: "Privacy Policy",  onPress: () => Alert.alert("Privacy Policy", "We collect minimal data to provide the service. Firebase handles authentication and storage securely.") },
            ].map((item, i) => (
              <TouchableOpacity key={item.label} className={`flex-row items-center justify-between px-4 py-4 ${i > 0 ? "border-t border-border" : ""}`} onPress={item.onPress} activeOpacity={0.7}>
                <View className="flex-row items-center gap-3">
                  <Text className="text-lg">{item.icon}</Text>
                  <Text className="text-base text-foreground font-medium">{item.label}</Text>
                </View>
                <Text className="text-muted text-xl">›</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Admin button - always visible for your UID */}
          {adminOk && (
            <TouchableOpacity
              className="bg-primary/10 border border-primary/20 rounded-2xl py-4 flex-row items-center justify-center gap-3"
              onPress={() => router.push("/admin")}
              activeOpacity={0.8}
            >
              <Text className="text-xl">🛡️</Text>
              <Text className="text-base font-bold text-primary">Admin Panel</Text>
            </TouchableOpacity>
          )}

          {/* Logout */}
          <TouchableOpacity className="bg-error/10 border border-error/20 rounded-2xl py-4 items-center" onPress={handleLogout} activeOpacity={0.8}>
            <Text className="text-base font-bold text-error">Logout</Text>
          </TouchableOpacity>

          <Text className="text-center text-xs text-muted">StudyHub v1.0 · Made with ❤️</Text>
        </View>
      </ScrollView>

      {/* Notifications Modal */}
      <Modal visible={notifModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView className="flex-1 bg-background">
          <View className="flex-row items-center justify-between px-4 py-4 border-b border-border">
            <TouchableOpacity onPress={() => setNotifModal(false)}><Text className="text-primary font-semibold text-base">Done</Text></TouchableOpacity>
            <Text className="text-base font-bold text-foreground">Notifications</Text>
            <View style={{ width: 44 }} />
          </View>
          <View className="p-4 gap-3">
            {[
              { label: "New uploads in my groups", on: true  },
              { label: "Document download alerts", on: true  },
              { label: "Daily bonus reminder",     on: true  },
              { label: "New group invites",         on: false },
            ].map(n => (
              <View key={n.label} className="flex-row items-center justify-between bg-surface p-4 rounded-xl border border-border">
                <Text className="text-base text-foreground flex-1">{n.label}</Text>
                <View className={`w-12 h-7 rounded-full px-1 justify-center ${n.on ? "bg-primary items-end" : "bg-border items-start"}`}>
                  <View className="w-5 h-5 bg-background rounded-full" />
                </View>
              </View>
            ))}
            <Text className="text-xs text-muted text-center mt-2">Full notification controls coming soon</Text>
          </View>
        </SafeAreaView>
      </Modal>

      {/* About Modal */}
      <Modal visible={aboutModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView className="flex-1 bg-background">
          <View className="flex-row items-center justify-between px-4 py-4 border-b border-border">
            <TouchableOpacity onPress={() => setAboutModal(false)}><Text className="text-primary font-semibold text-base">Close</Text></TouchableOpacity>
            <Text className="text-base font-bold text-foreground">About StudyHub</Text>
            <View style={{ width: 44 }} />
          </View>
          <ScrollView contentContainerStyle={{ padding: 24, alignItems: "center", gap: 12 }}>
            <View className="w-20 h-20 bg-primary rounded-2xl items-center justify-center mb-2">
              <Text className="text-5xl">📚</Text>
            </View>
            <Text className="text-2xl font-bold text-foreground">StudyHub</Text>
            <Text className="text-sm text-muted">Version 1.0.0</Text>
            <Text className="text-sm text-foreground leading-6 text-center mt-2">
              StudyHub is a campus knowledge sharing platform where students can upload and download study materials, connect with peers through groups and workspaces, and grow together academically.
            </Text>
            <View className="bg-surface rounded-xl p-4 border border-border gap-2 w-full mt-2">
              {["📄 Upload & download study materials", "👥 Create and join study groups", "🪙 Earn coins through contributions", "📢 Stay updated with announcements"].map(f => (
                <Text key={f} className="text-sm text-foreground">{f}</Text>
              ))}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </ScreenContainer>
  );
}
