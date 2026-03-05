import {
  View, Text, Pressable, ScrollView, Modal,
  TextInput, Alert, Switch, ActivityIndicator, Image
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useAuthContext } from "@/lib/auth-context";
import { useState, useEffect, useCallback } from "react";
import { useRouter } from "expo-router";
import { useFocusEffect } from "expo-router";
import {
  getUserProfile, updateUserProfile, getUserDocuments,
  subscribeToNotifications, markAllNotificationsRead, markNotificationRead,
  updateProfilePhoto,
  type UserProfile, type Document, type Notification
} from "@/lib/firestore-service";
import { uploadToCloudinary } from "@/lib/cloudinary";

let ImagePicker: any = null;
try { ImagePicker = require("expo-image-picker"); } catch (_) {}

export default function ProfileScreen() {
  const { user, logout } = useAuthContext();
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [myDocs, setMyDocs] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [editName, setEditName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const loadProfile = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    try {
      const [p, docs] = await Promise.all([
        getUserProfile(user.uid),
        getUserDocuments(user.uid),
      ]);
      setProfile(p);
      setMyDocs(docs);
    } catch (err) {
      console.error("Profile load error:", err);
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  // Refresh stats every time screen is focused
  useFocusEffect(useCallback(() => { loadProfile(); }, [loadProfile]));

  // Subscribe to notifications
  useEffect(() => {
    if (!user || user.isAnonymous) return;
    const unsub = subscribeToNotifications(user.uid, setNotifications);
    return unsub;
  }, [user?.uid]);

  const handleLogout = () => {
    Alert.alert("Logout", "Are you sure you want to logout?", [
      { text: "Cancel", style: "cancel" },
      { text: "Logout", style: "destructive", onPress: async () => { await logout(); router.replace("/login"); } },
    ]);
  };

  const openEdit = () => {
    setEditName(profile?.displayName || user?.displayName || "");
    setEditBio(profile?.bio || "");
    setShowEditModal(true);
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    if (!editName.trim()) { Alert.alert("Name required"); return; }
    setSaving(true);
    try {
      await updateUserProfile(user.uid, { displayName: editName.trim(), bio: editBio.trim() });
      setProfile((prev) => prev ? { ...prev, displayName: editName.trim(), bio: editBio.trim() } : prev);
      setShowEditModal(false);
      Alert.alert("Saved! ✅");
    } catch (_) {
      Alert.alert("Error", "Could not save profile.");
    } finally { setSaving(false); }
  };

  const handlePickPhoto = async () => {
    if (!user) return;
    if (!ImagePicker) {
      Alert.alert("Not Available", "Photo picker not available in this build.");
      return;
    }
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) { Alert.alert("Permission needed", "Allow access to photo library."); return; }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true, aspect: [1, 1], quality: 0.7,
      });

      if (!result.canceled && result.assets?.length > 0) {
        setUploadingPhoto(true);
        const asset = result.assets[0];
        const fileName = `avatar_${user.uid}.jpg`;
        const uploaded = await uploadToCloudinary(asset.uri, fileName, "image/jpeg");
        await updateProfilePhoto(user.uid, uploaded.url);
        setProfile((prev) => prev ? { ...prev, photoURL: uploaded.url } : prev);
        Alert.alert("Photo updated! 📸");
      }
    } catch (err) {
      Alert.alert("Error", "Could not update photo.");
    } finally { setUploadingPhoto(false); }
  };

  const handleMarkAllRead = async () => {
    if (!user) return;
    await markAllNotificationsRead(user.uid);
    setNotifications([]);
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

  const displayName = profile?.displayName || user?.displayName || "Student";
  const displayEmail = user?.email || (user?.isAnonymous ? "Guest Account" : "No email");
  const photoURL = profile?.photoURL || user?.photoURL;
  const unreadCount = notifications.length;

  return (
    <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={{ padding: 20, gap: 24, paddingBottom: 40 }}>

          {/* Header with notification bell */}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 26, fontWeight: "800", color: "#f1f5f9" }}>Profile</Text>
            {!user?.isAnonymous && (
              <Pressable
                style={({ pressed }) => ({ backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 12, padding: 12, borderWidth: 1, borderColor: "#334155", position: "relative" })}
                onPress={() => setShowNotifModal(true)}
              >
                <Text style={{ fontSize: 22 }}>🔔</Text>
                {unreadCount > 0 && (
                  <View style={{ position: "absolute", top: 6, right: 6, backgroundColor: "#ef4444", borderRadius: 8, minWidth: 16, height: 16, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ color: "#fff", fontSize: 10, fontWeight: "800" }}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
                  </View>
                )}
              </Pressable>
            )}
          </View>

          {/* Profile Card */}
          <View style={{ backgroundColor: "#1e293b", borderRadius: 20, padding: 24, alignItems: "center", gap: 14, borderWidth: 1, borderColor: "#334155" }}>
            {/* Avatar */}
            <Pressable onPress={!user?.isAnonymous ? handlePickPhoto : undefined} disabled={uploadingPhoto}>
              <View style={{ width: 90, height: 90, borderRadius: 45, backgroundColor: "#6366f133", alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "#6366f1", overflow: "hidden" }}>
                {uploadingPhoto ? (
                  <ActivityIndicator color="#6366f1" />
                ) : photoURL ? (
                  <Image source={{ uri: photoURL }} style={{ width: 90, height: 90 }} />
                ) : (
                  <Text style={{ fontSize: 44 }}>{user?.isAnonymous ? "👤" : "🎓"}</Text>
                )}
              </View>
              {!user?.isAnonymous && (
                <View style={{ position: "absolute", bottom: 0, right: 0, backgroundColor: "#6366f1", borderRadius: 10, padding: 4 }}>
                  <Text style={{ fontSize: 12 }}>📷</Text>
                </View>
              )}
            </Pressable>

            <View style={{ alignItems: "center", gap: 4 }}>
              <Text style={{ fontSize: 22, fontWeight: "800", color: "#f1f5f9" }}>{displayName}</Text>
              <Text style={{ fontSize: 14, color: "#64748b" }}>{displayEmail}</Text>
              {profile?.bio ? (
                <Text style={{ fontSize: 14, color: "#94a3b8", textAlign: "center", marginTop: 4, lineHeight: 20 }}>{profile.bio}</Text>
              ) : null}
            </View>

            {user?.isAnonymous ? (
              <View style={{ backgroundColor: "#f59e0b22", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: "#f59e0b44" }}>
                <Text style={{ fontSize: 13, color: "#f59e0b", textAlign: "center" }}>⚠️ Guest mode — sign in to save progress</Text>
              </View>
            ) : (
              <Pressable
                style={({ pressed }) => ({ backgroundColor: pressed ? "#4f46e5" : "#6366f1", borderRadius: 12, paddingVertical: 10, paddingHorizontal: 28 })}
                onPress={openEdit}
              >
                <Text style={{ color: "#fff", fontWeight: "700", fontSize: 14 }}>✏️ Edit Profile</Text>
              </Pressable>
            )}
          </View>

          {/* Stats — now refreshes on focus */}
          <View style={{ flexDirection: "row", gap: 12 }}>
            {[
              { label: "Uploaded", value: profile?.documentsUploaded ?? 0, icon: "📤", color: "#3b82f6" },
              { label: "Groups", value: profile?.groupsJoined ?? 0, icon: "👥", color: "#10b981" },
              { label: "Bookmarks", value: profile?.bookmarks?.length ?? 0, icon: "🔖", color: "#f59e0b" },
            ].map((stat) => (
              <View key={stat.label} style={{ flex: 1, backgroundColor: "#1e293b", borderRadius: 16, padding: 14, alignItems: "center", gap: 6, borderWidth: 1, borderColor: stat.color + "33" }}>
                <Text style={{ fontSize: 24 }}>{stat.icon}</Text>
                <Text style={{ fontSize: 24, fontWeight: "800", color: stat.color }}>{stat.value}</Text>
                <Text style={{ fontSize: 11, color: "#64748b", textAlign: "center" }}>{stat.label}</Text>
              </View>
            ))}
          </View>

          {/* My Uploads */}
          {myDocs.length > 0 && (
            <View style={{ gap: 12 }}>
              <Text style={{ fontSize: 18, fontWeight: "700", color: "#f1f5f9" }}>My Uploads</Text>
              {myDocs.slice(0, 3).map((doc) => (
                <View key={doc.id} style={{ backgroundColor: "#1e293b", borderRadius: 14, padding: 14, flexDirection: "row", gap: 12, alignItems: "center", borderWidth: 1, borderColor: "#334155" }}>
                  <Text style={{ fontSize: 24 }}>{doc.category === "notes" ? "📝" : doc.category === "books" ? "📗" : "📄"}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: "#f1f5f9" }} numberOfLines={1}>{doc.title}</Text>
                    <Text style={{ fontSize: 12, color: "#64748b" }}>{doc.subject} • ↓ {doc.downloads || 0} downloads</Text>
                  </View>
                  {doc.isPasswordProtected && <Text style={{ fontSize: 14 }}>🔐</Text>}
                </View>
              ))}
            </View>
          )}

          {/* About */}
          <View style={{ gap: 12 }}>
            <Text style={{ fontSize: 18, fontWeight: "700", color: "#f1f5f9" }}>About</Text>
            <View style={{ backgroundColor: "#1e293b", borderRadius: 16, borderWidth: 1, borderColor: "#334155", overflow: "hidden" }}>
              {[
                { label: "📱 About StudyHub", onPress: () => Alert.alert("StudyHub v1.0", "A peer-to-peer knowledge sharing platform for students.\n\nMade with ❤️ by Aniket") },
                { label: "📜 Terms of Service", onPress: () => Alert.alert("Terms", "Use StudyHub responsibly. Share only educational content.") },
                { label: "🔐 Privacy Policy", onPress: () => Alert.alert("Privacy", "Your data is stored securely in Firebase. Passwords are SHA-256 hashed.") },
              ].map((item, i, arr) => (
                <Pressable
                  key={item.label}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16, backgroundColor: pressed ? "#263548" : "transparent", borderBottomWidth: i < arr.length - 1 ? 1 : 0, borderBottomColor: "#334155" })}
                  onPress={item.onPress}
                >
                  <Text style={{ fontSize: 15, color: "#f1f5f9" }}>{item.label}</Text>
                  <Text style={{ color: "#64748b", fontSize: 18 }}>›</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Logout */}
          <Pressable
            style={({ pressed }) => ({ backgroundColor: pressed ? "#450a0a" : "#7f1d1d22", borderRadius: 14, paddingVertical: 16, alignItems: "center", borderWidth: 1, borderColor: "#7f1d1d44" })}
            onPress={handleLogout}
          >
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#ef4444" }}>Logout</Text>
          </Pressable>

          <Text style={{ textAlign: "center", fontSize: 12, color: "#334155" }}>Made with ❤️ by Aniket • StudyHub v1.0</Text>
        </View>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal visible={showEditModal} animationType="slide" presentationStyle="pageSheet">
        <View style={{ flex: 1, backgroundColor: "#0f172a", padding: 24 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 28 }}>
            <Text style={{ fontSize: 22, fontWeight: "800", color: "#f1f5f9" }}>Edit Profile</Text>
            <Pressable onPress={() => setShowEditModal(false)}>
              <Text style={{ color: "#64748b", fontSize: 16 }}>Cancel</Text>
            </Pressable>
          </View>
          <View style={{ gap: 20 }}>
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: "600", color: "#94a3b8" }}>Display Name *</Text>
              <TextInput
                style={{ backgroundColor: "#1e293b", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, color: "#f1f5f9", fontSize: 15, borderWidth: 1, borderColor: "#334155" }}
                placeholder="Your name" placeholderTextColor="#475569"
                value={editName} onChangeText={setEditName}
              />
            </View>
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: "600", color: "#94a3b8" }}>Bio</Text>
              <TextInput
                style={{ backgroundColor: "#1e293b", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, color: "#f1f5f9", fontSize: 15, height: 100, borderWidth: 1, borderColor: "#334155" }}
                placeholder="Tell others about yourself..." placeholderTextColor="#475569"
                value={editBio} onChangeText={setEditBio}
                multiline textAlignVertical="top"
              />
            </View>
            <Pressable
              style={({ pressed }) => ({ backgroundColor: editName.trim() && !saving ? (pressed ? "#4f46e5" : "#6366f1") : "#334155", borderRadius: 14, paddingVertical: 16, alignItems: "center" })}
              onPress={handleSaveProfile}
              disabled={!editName.trim() || saving}
            >
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={{ fontSize: 16, fontWeight: "700", color: "#fff" }}>Save Changes</Text>}
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Notifications Modal */}
      <Modal visible={showNotifModal} animationType="slide" presentationStyle="pageSheet">
        <View style={{ flex: 1, backgroundColor: "#0f172a", padding: 24 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <Text style={{ fontSize: 22, fontWeight: "800", color: "#f1f5f9" }}>🔔 Notifications</Text>
            <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
              {notifications.length > 0 && (
                <Pressable onPress={handleMarkAllRead}>
                  <Text style={{ color: "#6366f1", fontSize: 13, fontWeight: "600" }}>Mark all read</Text>
                </Pressable>
              )}
              <Pressable onPress={() => setShowNotifModal(false)}>
                <Text style={{ color: "#64748b", fontSize: 16 }}>Close</Text>
              </Pressable>
            </View>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            {notifications.length === 0 ? (
              <View style={{ alignItems: "center", paddingVertical: 60, gap: 12 }}>
                <Text style={{ fontSize: 48 }}>🔕</Text>
                <Text style={{ fontSize: 16, color: "#64748b" }}>No new notifications</Text>
              </View>
            ) : notifications.map((notif) => (
              <Pressable
                key={notif.id}
                style={({ pressed }) => ({ backgroundColor: pressed ? "#263548" : "#1e293b", borderRadius: 14, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: "#334155", flexDirection: "row", gap: 12 })}
                onPress={() => markNotificationRead(notif.id)}
              >
                <Text style={{ fontSize: 24 }}>{notif.type === "message" ? "💬" : notif.type === "upload" ? "📤" : "👥"}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: "#f1f5f9" }}>{notif.title}</Text>
                  <Text style={{ fontSize: 13, color: "#94a3b8", marginTop: 2 }}>{notif.body}</Text>
                  <Text style={{ fontSize: 11, color: "#475569", marginTop: 4 }}>{formatTimeAgo(notif.createdAt)}</Text>
                </View>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#6366f1", alignSelf: "center" }} />
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

function formatTimeAgo(ts: any): string {
  if (!ts?.toDate) return "";
  const diff = Date.now() - ts.toDate().getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
}
