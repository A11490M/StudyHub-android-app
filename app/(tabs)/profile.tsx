import {
  View, Text, ScrollView, Pressable, Alert,
  ActivityIndicator, TextInput, Modal, Image
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useAuthContext } from "@/lib/auth-context";
import { useRouter } from "expo-router";
import { useState, useCallback } from "react";
import { useFocusEffect } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import {
  getUserProfile, updateUserProfile, updateProfilePhoto,
  subscribeToNotifications, markAllNotificationsRead,
  getUserCoins, getCoinTransactions, awardCoins,
  type UserProfile, type Notification
} from "@/lib/firestore-service";
import { showRewardedAd } from "@/lib/admob";

// Helper: wraps any promise with a timeout
function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>(resolve => setTimeout(() => resolve(fallback), ms))
  ]);
}



const CLOUDINARY_URL = "https://api.cloudinary.com/v1_1/dgn71auou/image/upload";
const CLOUDINARY_PRESET = "studyhub_unsigned";
const MAX_DAILY_WATCHES = 10;

export default function ProfileScreen() {
  const { user, logout } = useAuthContext();
  const router = useRouter();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [editName, setEditName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [showCoinModal, setShowCoinModal] = useState(false);
  const [coins, setCoins] = useState(0);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [watchCount, setWatchCount] = useState(0);
  const [watchingAd, setWatchingAd] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    try {
      const [p, c, txs] = await Promise.all([
        withTimeout(getUserProfile(user.uid), 8000, null),
        withTimeout(getUserCoins(user.uid), 8000, 0),
        withTimeout(getCoinTransactions(user.uid), 8000, []),
      ]);
      if (p) {
        setProfile(p);
        setEditName(p.displayName || "");
        setEditBio(p.bio || "");
      }
      setCoins(c ?? 0);
      setTransactions(txs ?? []);
      const today = new Date().toDateString();
      const todayWatches = (txs ?? []).filter((t: any) => t.reason?.startsWith(`watch_ad_${today}`)).length;
      setWatchCount(todayWatches);
    } catch (_) {}
    setLoading(false);
  }, [user?.uid]);

  useFocusEffect(useCallback(() => {
    loadAll();
    if (!user || user.isAnonymous) return;
    const unsub = subscribeToNotifications(user.uid, (notifs) => {
      setNotifications(notifs);
      setUnreadCount(notifs.filter((n) => !n.read).length);
    });
    return unsub;
  }, [user?.uid]));

  const handleSave = async () => {
    if (!user || !profile) return;
    setSaving(true);
    try {
      await updateUserProfile(user.uid, { displayName: editName.trim(), bio: editBio.trim() });
      setProfile((p) => p ? { ...p, displayName: editName.trim(), bio: editBio.trim() } : p);
      Alert.alert("✅ Saved", "Profile updated!");
    } catch (_) { Alert.alert("Error", "Could not save."); }
    setSaving(false);
  };

  const handlePhotoUpload = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert("Permission needed", "Allow photo access to upload a profile picture."); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (result.canceled || !result.assets?.[0]) return;
    setUploadingPhoto(true);
    try {
      const asset = result.assets[0];
      const formData = new FormData();
      formData.append("file", { uri: asset.uri, type: "image/jpeg", name: `avatar_${user!.uid}.jpg` } as any);
      formData.append("upload_preset", CLOUDINARY_PRESET);
      formData.append("public_id", `avatar_${user!.uid}`);
      const res = await fetch(CLOUDINARY_URL, { method: "POST", body: formData });
      const data = await res.json();
      if (data.secure_url) {
        await updateProfilePhoto(user!.uid, data.secure_url);
        setProfile((p) => p ? { ...p, photoURL: data.secure_url } : p);
      }
    } catch (_) { Alert.alert("Error", "Could not upload photo."); }
    setUploadingPhoto(false);
  };

  const handleMarkAllRead = async () => {
    if (!user) return;
    await markAllNotificationsRead(user.uid);
    setUnreadCount(0);
  };

  const handleWatchAd = async () => {
    if (!user) return;
    if (watchCount >= MAX_DAILY_WATCHES) {
      Alert.alert("Daily limit reached", `You can watch up to ${MAX_DAILY_WATCHES} ads per day.`);
      return;
    }
    setWatchingAd(true);
    try {
      // Timeout safety — never load forever
      const earned = await Promise.race([
        showRewardedAd(),
        new Promise<number>(resolve => setTimeout(() => resolve(0), 8000))
      ]);
      if (earned > 0) {
        const today = new Date().toDateString();
        await awardCoins(user.uid, earned, `watch_ad_${today}_${Date.now()}`);
        setCoins((c) => c + earned);
        setWatchCount((w) => w + 1);
        Alert.alert(`🎉 +${earned} Coin${earned > 1 ? "s" : ""}!`, earned === 5 ? "🏆 Maximum reward!" : earned >= 3 ? "🎯 Great reward!" : "Keep watching to earn more!");
        const newTxs = await getCoinTransactions(user.uid);
        setTransactions(newTxs);
      } else {
        Alert.alert("Ad not available", "No ad available right now. Try again in a moment.\n\n(Ads show after AdMob review is approved)");
      }
    } catch (_) {} finally { setWatchingAd(false); }
  };

  const handleDailyBonus = async () => {
    if (!user) return;
    const today = new Date().toDateString();
    const claimed = transactions.find((t: any) => t.reason === `daily_${today}`);
    if (claimed) { Alert.alert("Already claimed!", "Come back tomorrow for another coin 😊"); return; }
    await awardCoins(user.uid, 1, `daily_${today}`);
    setCoins((c) => c + 1);
    Alert.alert("🎉 +1 Coin!", "Daily login bonus claimed!");
    loadAll();
  };

  if (loading) {
    return (
      <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color="#6366f1" />
        </View>
      </ScreenContainer>
    );
  }

  if (!user) {
    return (
      <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 32 }}>
          <Text style={{ fontSize: 48 }}>👤</Text>
          <Text style={{ fontSize: 22, fontWeight: "800", color: "#f1f5f9", textAlign: "center" }}>Not signed in</Text>
          <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#4f46e5" : "#6366f1", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 32 })} onPress={() => router.replace("/login")}>
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>Sign In</Text>
          </Pressable>
        </View>
      </ScreenContainer>
    );
  }

  const adsRemaining = MAX_DAILY_WATCHES - watchCount;

  return (
    <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 40 }}>

        {/* ── Header row ── */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontSize: 26, fontWeight: "800", color: "#f1f5f9" }}>My Profile</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {/* Notification Bell */}
            {!user.isAnonymous && (
              <Pressable
                style={({ pressed }) => ({ backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 12, padding: 10, position: "relative", borderWidth: 1, borderColor: "#334155" })}
                onPress={() => setShowNotifModal(true)}>
                <Text style={{ fontSize: 20 }}>🔔</Text>
                {unreadCount > 0 && (
                  <View style={{ position: "absolute", top: 4, right: 4, backgroundColor: "#ef4444", borderRadius: 8, minWidth: 16, height: 16, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ color: "#fff", fontSize: 9, fontWeight: "800" }}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
                  </View>
                )}
              </Pressable>
            )}
          </View>
        </View>

        {/* ── Avatar + Name ── */}
        <View style={{ alignItems: "center", gap: 12 }}>
          <Pressable onPress={handlePhotoUpload} disabled={uploadingPhoto} style={{ position: "relative" }}>
            <View style={{ width: 90, height: 90, borderRadius: 45, backgroundColor: "#6366f1", alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "#6366f133", overflow: "hidden" }}>
              {uploadingPhoto
                ? <ActivityIndicator color="#fff" />
                : profile?.photoURL
                  ? <Image source={{ uri: profile.photoURL }} style={{ width: 90, height: 90 }} />
                  : <Text style={{ fontSize: 36 }}>{(profile?.displayName || user.email || "?")[0].toUpperCase()}</Text>
              }
            </View>
            <View style={{ position: "absolute", bottom: 0, right: 0, backgroundColor: "#f59e0b", borderRadius: 12, padding: 4 }}>
              <Text style={{ fontSize: 12 }}>📷</Text>
            </View>
          </Pressable>
          <Text style={{ fontSize: 20, fontWeight: "800", color: "#f1f5f9" }}>{profile?.displayName || "Student"}</Text>
          <Text style={{ fontSize: 13, color: "#64748b" }}>{user.email || "Guest User"}</Text>
        </View>

        {/* ── COIN BALANCE CARD (tap to open coin manager) ── */}
        <Pressable
          style={({ pressed }) => ({
            backgroundColor: pressed ? "#1a2540" : "#1e293b",
            borderRadius: 20, padding: 20,
            borderWidth: 2, borderColor: "#f59e0b55",
            flexDirection: "row", alignItems: "center", gap: 16,
          })}
          onPress={() => setShowCoinModal(true)}>
          <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: "#f59e0b22", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#f59e0b44" }}>
            <Text style={{ fontSize: 30 }}>🪙</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, color: "#94a3b8", fontWeight: "600" }}>Coin Balance</Text>
            <Text style={{ fontSize: 32, fontWeight: "800", color: "#f59e0b" }}>{coins}</Text>
            <Text style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>Tap to manage coins & watch ads</Text>
          </View>
          <Text style={{ fontSize: 22, color: "#f59e0b" }}>›</Text>
        </Pressable>

        {/* ── Stats ── */}
        <View style={{ backgroundColor: "#1e293b", borderRadius: 16, padding: 16, borderWidth: 1, borderColor: "#334155" }}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: "#f1f5f9", marginBottom: 14 }}>My Stats</Text>
          <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
            {[
              { label: "Uploads",   value: String(profile?.documentsUploaded || 0), icon: "⬆️" },
              { label: "Groups",    value: String(profile?.groupsJoined || 0),       icon: "👥" },
              { label: "Bookmarks", value: String(profile?.bookmarks?.length || 0),  icon: "🔖" },
              { label: "Coins",     value: String(coins),                             icon: "🪙" },
            ].map((stat) => (
              <View key={stat.label} style={{ alignItems: "center", gap: 4 }}>
                <Text style={{ fontSize: 20 }}>{stat.icon}</Text>
                <Text style={{ fontSize: 20, fontWeight: "800", color: "#f1f5f9" }}>{stat.value}</Text>
                <Text style={{ fontSize: 11, color: "#64748b" }}>{stat.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* ── Guest prompt ── */}
        {user.isAnonymous && (
          <View style={{ backgroundColor: "#6366f111", borderRadius: 16, padding: 20, gap: 12, borderWidth: 1, borderColor: "#6366f144", alignItems: "center" }}>
            <Text style={{ fontSize: 28 }}>👤</Text>
            <Text style={{ fontSize: 16, fontWeight: "800", color: "#f1f5f9", textAlign: "center" }}>Browsing as Guest</Text>
            <Text style={{ fontSize: 13, color: "#64748b", textAlign: "center", lineHeight: 20 }}>Create a free account to upload, join groups, and earn coins!</Text>
            <Pressable
              style={({ pressed }) => ({ backgroundColor: pressed ? "#4f46e5" : "#6366f1", borderRadius: 12, paddingVertical: 13, paddingHorizontal: 32, marginTop: 4 })}
              onPress={() => { logout(); router.replace("/login"); }}>
              <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>🔵 Sign In with Google</Text>
            </Pressable>
          </View>
        )}

        {/* ── Edit Profile ── */}
        {!user.isAnonymous && (
          <View style={{ backgroundColor: "#1e293b", borderRadius: 16, padding: 20, gap: 14, borderWidth: 1, borderColor: "#334155" }}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: "#f1f5f9" }}>Edit Profile</Text>
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 12, color: "#64748b", fontWeight: "600" }}>DISPLAY NAME</Text>
              <TextInput
                style={{ backgroundColor: "#0f172a", borderRadius: 10, borderWidth: 1, borderColor: "#334155", color: "#f1f5f9", padding: 12, fontSize: 15 }}
                value={editName} onChangeText={setEditName} placeholder="Your name" placeholderTextColor="#475569" />
            </View>
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 12, color: "#64748b", fontWeight: "600" }}>BIO</Text>
              <TextInput
                style={{ backgroundColor: "#0f172a", borderRadius: 10, borderWidth: 1, borderColor: "#334155", color: "#f1f5f9", padding: 12, fontSize: 15, height: 80, textAlignVertical: "top" }}
                value={editBio} onChangeText={setEditBio} placeholder="Tell others about yourself..." placeholderTextColor="#475569" multiline />
            </View>
            <Pressable
              style={({ pressed }) => ({ backgroundColor: pressed ? "#4f46e5" : "#6366f1", borderRadius: 12, paddingVertical: 14, alignItems: "center" })}
              onPress={handleSave} disabled={saving}>
              {saving ? <ActivityIndicator color="#fff" size="small" /> : <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>Save Changes</Text>}
            </Pressable>
          </View>
        )}

        {/* ── Sign out ── */}
        <Pressable
          style={({ pressed }) => ({ backgroundColor: pressed ? "#450a0a" : "#7f1d1d22", borderRadius: 14, paddingVertical: 14, alignItems: "center", borderWidth: 1, borderColor: "#7f1d1d55" })}
          onPress={() => Alert.alert("Sign Out", "Are you sure?", [{ text: "Cancel", style: "cancel" }, { text: "Sign Out", style: "destructive", onPress: logout }])}>
          <Text style={{ color: "#ef4444", fontWeight: "700", fontSize: 15 }}>{user.isAnonymous ? "👤 Exit Guest Mode" : "🚪 Sign Out"}</Text>
        </Pressable>

      </ScrollView>

      {/* ════════════════════════════════════════════
          COIN MANAGER MODAL
      ════════════════════════════════════════════ */}
      <Modal visible={showCoinModal} animationType="slide" transparent>
        <View style={{ flex: 1, backgroundColor: "#000000cc" }}>
          <Pressable style={{ flex: 1 }} onPress={() => setShowCoinModal(false)} />
          <View style={{ backgroundColor: "#0f172a", borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: "92%", borderTopWidth: 2, borderTopColor: "#f59e0b44" }}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 24, gap: 20, paddingBottom: 40 }}>

              {/* Header */}
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontSize: 22, fontWeight: "800", color: "#f1f5f9" }}>🪙 Coin Manager</Text>
                <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 })} onPress={() => setShowCoinModal(false)}>
                  <Text style={{ color: "#94a3b8", fontWeight: "700" }}>✕ Close</Text>
                </Pressable>
              </View>

              {/* Balance */}
              <View style={{ backgroundColor: "#1e293b", borderRadius: 20, padding: 24, alignItems: "center", borderWidth: 1, borderColor: "#f59e0b33", gap: 6 }}>
                <Text style={{ fontSize: 15, color: "#94a3b8", fontWeight: "600" }}>Your Balance</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Text style={{ fontSize: 48 }}>🪙</Text>
                  <Text style={{ fontSize: 52, fontWeight: "800", color: "#f59e0b" }}>{coins}</Text>
                </View>
                <Text style={{ fontSize: 12, color: "#64748b" }}>Use coins to download study materials</Text>
                {/* Daily bonus button */}
                <Pressable
                  style={({ pressed }) => ({ marginTop: 6, backgroundColor: pressed ? "#d97706" : "#f59e0b22", borderRadius: 12, paddingHorizontal: 20, paddingVertical: 10, borderWidth: 1, borderColor: "#f59e0b55" })}
                  onPress={() => { setShowCoinModal(false); setTimeout(handleDailyBonus, 300); }}>
                  <Text style={{ color: "#f59e0b", fontWeight: "700", fontSize: 13 }}>📅 Claim Daily Bonus (+1 coin)</Text>
                </Pressable>
              </View>

              {/* Download costs info */}
              <View style={{ backgroundColor: "#1e293b", borderRadius: 16, padding: 18, gap: 12, borderWidth: 1, borderColor: "#334155" }}>
                <Text style={{ fontSize: 15, fontWeight: "700", color: "#f1f5f9" }}>📥 Download Costs</Text>
                <Text style={{ fontSize: 12, color: "#64748b" }}>Each download deducts coins from your balance</Text>
                {[
                  { cat: "📝 Notes",            cost: DOWNLOAD_COSTS.notes  ?? DEFAULT_DOWNLOAD_COST, color: "#6366f1" },
                  { cat: "📄 Research Papers",   cost: DOWNLOAD_COSTS.papers ?? DEFAULT_DOWNLOAD_COST, color: "#10b981" },
                  { cat: "📗 Books / Textbooks", cost: DOWNLOAD_COSTS.books  ?? DEFAULT_DOWNLOAD_COST, color: "#f59e0b" },
                ].map((item) => (
                  <View key={item.cat} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#0f172a", borderRadius: 10, padding: 12 }}>
                    <Text style={{ fontSize: 14, color: "#94a3b8" }}>{item.cat}</Text>
                    <View style={{ backgroundColor: item.color + "22", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 5 }}>
                      <Text style={{ color: item.color, fontWeight: "800", fontSize: 14 }}>{item.cost} 🪙</Text>
                    </View>
                  </View>
                ))}
              </View>

              {/* Watch ad to earn — MAIN FEATURE */}
              <View style={{ backgroundColor: "#6366f111", borderRadius: 20, padding: 20, gap: 14, borderWidth: 2, borderColor: "#6366f155" }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Text style={{ fontSize: 36 }}>🎬</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 17, fontWeight: "800", color: "#f1f5f9" }}>Watch Ad → Earn Coins</Text>
                    <Text style={{ fontSize: 12, color: "#64748b", marginTop: 3 }}>Watch a short video and earn 1–5 coins randomly</Text>
                  </View>
                </View>

                {/* Coin possibility display */}
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  {[
                    { n: 1, label: "Common",  bg: "#10b98122", border: "#10b98144", color: "#10b981" },
                    { n: 2, label: "Common",  bg: "#10b98122", border: "#10b98144", color: "#10b981" },
                    { n: 3, label: "Rare",    bg: "#f59e0b22", border: "#f59e0b44", color: "#f59e0b" },
                    { n: 4, label: "Rare",    bg: "#f59e0b22", border: "#f59e0b44", color: "#f59e0b" },
                    { n: 5, label: "Epic! 🏆", bg: "#ef444422", border: "#ef444444", color: "#ef4444" },
                  ].map(({ n, label, bg, border, color }) => (
                    <View key={n} style={{ alignItems: "center", gap: 4 }}>
                      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: bg, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: border }}>
                        <Text style={{ fontSize: 16, fontWeight: "800", color }}>{n}</Text>
                      </View>
                      <Text style={{ fontSize: 9, color: "#475569", textAlign: "center" }}>{label}</Text>
                    </View>
                  ))}
                </View>

                {/* Progress bar */}
                <View style={{ gap: 6 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <Text style={{ fontSize: 12, color: "#64748b" }}>Today's ads watched</Text>
                    <Text style={{ fontSize: 12, color: "#6366f1", fontWeight: "700" }}>{watchCount}/{MAX_DAILY_WATCHES}</Text>
                  </View>
                  <View style={{ height: 6, backgroundColor: "#1e293b", borderRadius: 3, overflow: "hidden" }}>
                    <View style={{ height: "100%", width: `${(watchCount / MAX_DAILY_WATCHES) * 100}%`, backgroundColor: "#6366f1", borderRadius: 3 }} />
                  </View>
                </View>

                <Pressable
                  style={({ pressed }) => ({
                    backgroundColor: adsRemaining <= 0 ? "#334155" : watchingAd ? "#4f46e5" : pressed ? "#4f46e5" : "#6366f1",
                    borderRadius: 14, paddingVertical: 16, alignItems: "center",
                    flexDirection: "row", justifyContent: "center", gap: 10,
                  })}
                  onPress={handleWatchAd}
                  disabled={watchingAd || adsRemaining <= 0}>
                  {watchingAd
                    ? <><ActivityIndicator color="#fff" size="small" /><Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>Loading Ad...</Text></>
                    : adsRemaining <= 0
                      ? <Text style={{ color: "#64748b", fontWeight: "700", fontSize: 15 }}>Daily limit reached 🔒</Text>
                      : <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>🎬 Watch Ad — Earn Coins ({adsRemaining} left today)</Text>
                  }
                </Pressable>
              </View>

              {/* How to earn more */}
              <View style={{ backgroundColor: "#1e293b", borderRadius: 16, padding: 18, gap: 0, borderWidth: 1, borderColor: "#334155", overflow: "hidden" }}>
                <Text style={{ fontSize: 15, fontWeight: "700", color: "#f1f5f9", marginBottom: 12 }}>💡 All Ways to Earn</Text>
                {[
                  { icon: "🎬", action: "Watch a video ad",       reward: "1–5 coins", color: "#6366f1" },
                  { icon: "⬆️", action: "Upload a document",      reward: "+3 coins",  color: "#10b981" },
                  { icon: "📅", action: "Daily login bonus",       reward: "+1 coin",   color: "#f59e0b" },
                  { icon: "🎉", action: "Welcome bonus",           reward: "+10 coins", color: "#ec4899" },
                  { icon: "⭐", action: "Get a 5-star rating",     reward: "+2 coins",  color: "#f59e0b" },
                  { icon: "👥", action: "Create a study group",    reward: "+2 coins",  color: "#3b82f6" },
                ].map((item, i, arr) => (
                  <View key={item.action} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12, borderBottomWidth: i < arr.length - 1 ? 1 : 0, borderBottomColor: "#334155", gap: 12 }}>
                    <Text style={{ fontSize: 22, width: 30, textAlign: "center" }}>{item.icon}</Text>
                    <Text style={{ flex: 1, fontSize: 13, color: "#f1f5f9" }}>{item.action}</Text>
                    <View style={{ backgroundColor: item.color + "22", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}>
                      <Text style={{ color: item.color, fontWeight: "700", fontSize: 12 }}>{item.reward}</Text>
                    </View>
                  </View>
                ))}
              </View>

              {/* Recent transactions */}
              {transactions.length > 0 && (
                <View style={{ backgroundColor: "#1e293b", borderRadius: 16, padding: 18, gap: 0, borderWidth: 1, borderColor: "#334155", overflow: "hidden" }}>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: "#f1f5f9", marginBottom: 12 }}>📋 Recent Activity</Text>
                  {transactions.slice(0, 6).map((tx: any, i: number) => (
                    <View key={tx.id || i} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: i < 5 ? 1 : 0, borderBottomColor: "#334155", gap: 10 }}>
                      <Text style={{ fontSize: 18 }}>{tx.amount > 0 ? "📈" : "📉"}</Text>
                      <Text style={{ flex: 1, fontSize: 12, color: "#94a3b8" }}>{formatReason(tx.reason)}</Text>
                      <Text style={{ fontSize: 14, fontWeight: "800", color: tx.amount > 0 ? "#10b981" : "#ef4444" }}>
                        {tx.amount > 0 ? "+" : ""}{tx.amount} 🪙
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Full store link */}
              <Pressable
                style={({ pressed }) => ({ backgroundColor: pressed ? "#1a2540" : "#1e293b", borderRadius: 14, paddingVertical: 14, alignItems: "center", borderWidth: 1, borderColor: "#334155" })}
                onPress={() => { setShowCoinModal(false); setTimeout(() => router.push("/coin-store"), 300); }}>
                <Text style={{ color: "#6366f1", fontWeight: "700", fontSize: 15 }}>🪙 Open Full Coin Store →</Text>
              </Pressable>

            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ════════════════════════════════════════════
          NOTIFICATIONS MODAL
      ════════════════════════════════════════════ */}
      <Modal visible={showNotifModal} animationType="slide" transparent>
        <View style={{ flex: 1, backgroundColor: "#000000cc" }}>
          <Pressable style={{ flex: 1 }} onPress={() => setShowNotifModal(false)} />
          <View style={{ backgroundColor: "#0f172a", borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: "70%", padding: 24, gap: 16, borderTopWidth: 2, borderTopColor: "#6366f144" }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 20, fontWeight: "800", color: "#f1f5f9" }}>🔔 Notifications</Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                {unreadCount > 0 && (
                  <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 })} onPress={handleMarkAllRead}>
                    <Text style={{ color: "#6366f1", fontSize: 12, fontWeight: "700" }}>Mark all read</Text>
                  </Pressable>
                )}
                <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 })} onPress={() => setShowNotifModal(false)}>
                  <Text style={{ color: "#94a3b8", fontWeight: "700" }}>✕</Text>
                </Pressable>
              </View>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {notifications.length === 0
                ? <View style={{ alignItems: "center", paddingVertical: 32 }}>
                    <Text style={{ fontSize: 36 }}>🔕</Text>
                    <Text style={{ color: "#64748b", marginTop: 10, fontSize: 15 }}>No notifications yet</Text>
                  </View>
                : notifications.map((n, i) => (
                    <View key={n.id} style={{ backgroundColor: n.read ? "#1e293b" : "#6366f111", borderRadius: 12, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: n.read ? "#334155" : "#6366f133" }}>
                      <Text style={{ fontSize: 13, color: "#f1f5f9", fontWeight: n.read ? "400" : "700" }}>{n.message}</Text>
                      {!n.read && <View style={{ position: "absolute", top: 14, right: 14, width: 8, height: 8, borderRadius: 4, backgroundColor: "#6366f1" }} />}
                    </View>
                  ))
              }
            </ScrollView>
          </View>
        </View>
      </Modal>

    </ScreenContainer>
  );
}

function formatReason(reason: string): string {
  if (!reason) return "Transaction";
  if (reason.startsWith("watch_ad_")) return "🎬 Watched video ad";
  if (reason.startsWith("daily_")) return "📅 Daily login bonus";
  if (reason === "upload") return "⬆️ Uploaded a document";
  if (reason === "download") return "⬇️ Downloaded a document";
  if (reason === "welcome") return "🎉 Welcome bonus";
  return reason;
}
