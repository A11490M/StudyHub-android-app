import {
  ScrollView, Text, View, TouchableOpacity, ActivityIndicator,
  Modal, Image, FlatList,
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useAuthContext } from "@/lib/auth-context";
import { useState, useEffect, useCallback, useRef } from "react";
import { getUserProfile } from "@/lib/firestore-service";
import { useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { subscribeAnnouncements, subscribeAppSettings, type AppSettings, DEFAULT_SETTINGS } from "@/lib/admin-service";
import { collection, query, where, orderBy, limit, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";

const ANNO_COLORS: Record<string, { border: string; badge: string; badgeTxt: string }> = {
  info:    { border: "#3B82F6", badge: "#1D4ED8", badgeTxt: "#93C5FD" },
  success: { border: "#10B981", badge: "#166534", badgeTxt: "#86EFAC" },
  warning: { border: "#F59E0B", badge: "#854D0E", badgeTxt: "#FDE68A" },
  urgent:  { border: "#EF4444", badge: "#7F1D1D", badgeTxt: "#FCA5A5" },
};
const ANNO_LABELS: Record<string, string> = {
  info: "ℹ️ Info", success: "✅ Update", warning: "⚠️ Warning", urgent: "🚨 Urgent",
};

const SUBJECTS = ["All", "Maths", "Physics", "Chemistry", "Biology", "English", "History", "CS", "Economics"];
const CAT_ACCENT: Record<string, string> = { notes: "#6366F1", books: "#10B981", papers: "#F59E0B" };

function pdfThumb(url: string): string | null {
  if (!url || !url.includes("cloudinary.com") || !url.toLowerCase().includes(".pdf")) return null;
  try {
    return url
      .replace("/raw/upload/",   "/image/upload/pg_1,f_jpg,w_300,h_420,c_fit/")
      .replace("/image/upload/", "/image/upload/pg_1,f_jpg,w_300,h_420,c_fit/")
      .replace("pg_1,f_jpg,w_300,h_420,c_fit/pg_1,f_jpg,w_300,h_420,c_fit/", "pg_1,f_jpg,w_300,h_420,c_fit/");
  } catch { return null; }
}

function fmtSize(b: number) {
  return b < 1048576 ? (b / 1024).toFixed(0) + " KB" : (b / 1048576).toFixed(1) + " MB";
}

export default function HomeScreen() {
  const { user } = useAuthContext();
  const router   = useRouter();

  const [userProfile,    setUserProfile]    = useState<any>(null);
  const [loading,        setLoading]        = useState(true);
  const [announcements,  setAnnouncements]  = useState<any[]>([]);
  const [appSettings,    setAppSettings]    = useState<AppSettings>(DEFAULT_SETTINGS);
  const [recentDocs,     setRecentDocs]     = useState<any[]>([]);
  const [activeSubject,  setActiveSubject]  = useState("All");
  const [bannerVisible,  setBannerVisible]  = useState(false);
  const bannerShownRef = useRef(false);

  // ── Subscriptions ──────────────────────────────────────────────────────────
  useEffect(() => {
    const unsubAnno = subscribeAnnouncements(setAnnouncements);
    const unsubSettings = subscribeAppSettings((s) => {
      setAppSettings(s);
      if (s.bannerEnabled && s.bannerImageUrl && !bannerShownRef.current) {
        bannerShownRef.current = true;
        setBannerVisible(true);
      }
    });
    return () => { unsubAnno(); unsubSettings(); };
  }, []);

  // ── Recent docs ────────────────────────────────────────────────────────────
  const loadRecentDocs = useCallback(async () => {
    try {
      // Try with orderBy first (needs index), fall back without
      let snap;
      try {
        snap = await getDocs(query(
          collection(db, "documents"),
          where("visibility", "==", "public"),
          orderBy("createdAt", "desc"),
          limit(15)
        ));
      } catch {
        snap = await getDocs(query(
          collection(db, "documents"),
          where("visibility", "==", "public"),
          limit(20)
        ));
      }
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
      docs.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      setRecentDocs(docs.slice(0, 15));
    } catch {}
  }, []);

  // ── Profile ────────────────────────────────────────────────────────────────
  const loadProfile = useCallback(async () => {
    if (!user?.uid) { setLoading(false); return; }
    try {
      const p = await getUserProfile(user.uid);
      setUserProfile(p);
    } catch {} finally { setLoading(false); }
  }, [user]);

  useFocusEffect(useCallback(() => {
    loadProfile();
    loadRecentDocs();
  }, [loadProfile, loadRecentDocs]));

  // ── Maintenance ────────────────────────────────────────────────────────────
  if (appSettings.maintenanceMode) {
    return (
      <ScreenContainer>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32 }}>
          <Text style={{ fontSize: 56, marginBottom: 20 }}>🔧</Text>
          <Text style={{ fontSize: 22, fontWeight: "800", color: "#F8FAFC", marginBottom: 10, textAlign: "center" }}>Under Maintenance</Text>
          <Text style={{ fontSize: 14, color: "#94A3B8", textAlign: "center", lineHeight: 22 }}>
            {appSettings.maintenanceMessage || "We'll be back shortly!"}
          </Text>
        </View>
      </ScreenContainer>
    );
  }

  if (loading) {
    return (
      <ScreenContainer className="items-center justify-center">
        <ActivityIndicator size="large" color="#6366F1" />
      </ScreenContainer>
    );
  }

  const firstName = (userProfile?.name || user?.displayName || "Student").split(" ")[0];

  const sortedAnnouncements = [...announcements].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return 0;
  });

  // Filter recent docs by subject
  const filteredDocs = activeSubject === "All"
    ? recentDocs
    : recentDocs.filter(d => d.subject?.toLowerCase() === activeSubject.toLowerCase());

  return (
    <ScreenContainer>

      {/* ── Banner modal ── */}
      <Modal visible={bannerVisible} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.85)", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <View style={{ width: "100%", backgroundColor: "#1E293B", borderRadius: 20, overflow: "hidden", maxWidth: 400 }}>
            <TouchableOpacity
              style={{ position: "absolute", top: 12, right: 12, zIndex: 10, backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 20, width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
              onPress={() => setBannerVisible(false)}>
              <Text style={{ color: "#FFF", fontSize: 16, fontWeight: "700" }}>✕</Text>
            </TouchableOpacity>
            <Image source={{ uri: appSettings.bannerImageUrl }} style={{ width: "100%", height: 220 }} resizeMode="cover" />
            {appSettings.bannerTitle ? (
              <View style={{ padding: 16 }}>
                <Text style={{ fontSize: 15, fontWeight: "700", color: "#F8FAFC", textAlign: "center" }}>{appSettings.bannerTitle}</Text>
              </View>
            ) : <View style={{ height: 8 }} />}
            <TouchableOpacity
              style={{ margin: 16, marginTop: 4, backgroundColor: "#6366F1", borderRadius: 12, paddingVertical: 13, alignItems: "center" }}
              onPress={() => setBannerVisible(false)}>
              <Text style={{ color: "#FFF", fontWeight: "700", fontSize: 14 }}>Got it ✓</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>

        {/* ── Header ── */}
        <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 }}>
          <Text style={{ fontSize: 26, fontWeight: "800", color: "#F8FAFC" }}>
            Hey, {firstName} 👋
          </Text>
          <Text style={{ fontSize: 14, color: "#64748B", marginTop: 3 }}>
            What would you like to study today?
          </Text>
        </View>

        {/* ── Stats row ── */}
        <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 20, marginBottom: 24 }}>
          {[
            { label: "Uploads", value: userProfile?.documentsUploaded ?? 0, icon: "📄", route: "/my-documents",  accent: "#6366F1" },
            { label: "Groups",  value: userProfile?.groupsJoined ?? 0,      icon: "👥", route: "/my-groups",     accent: "#10B981" },
            { label: "Coins",   value: userProfile?.coins ?? 0,             icon: "🪙", route: "/coin-centre",   accent: "#F59E0B" },
          ].map(s => (
            <TouchableOpacity key={s.label}
              style={{ flex: 1, backgroundColor: "#1E293B", borderRadius: 16, padding: 14, alignItems: "center", borderWidth: 1, borderColor: "#334155" }}
              onPress={() => router.push(s.route as any)} activeOpacity={0.75}>
              <Text style={{ fontSize: 22, marginBottom: 6 }}>{s.icon}</Text>
              <Text style={{ fontSize: 20, fontWeight: "800", color: "#F8FAFC" }}>{s.value}</Text>
              <Text style={{ fontSize: 11, color: "#64748B", marginTop: 2 }}>{s.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Announcements ── */}
        {sortedAnnouncements.length > 0 && (
          <View style={{ paddingHorizontal: 20, marginBottom: 28 }}>
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#475569", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 10 }}>
              📢 Announcements
            </Text>
            <View style={{ gap: 8 }}>
              {sortedAnnouncements.map(ann => {
                const c = ANNO_COLORS[ann.type] ?? ANNO_COLORS.info;
                return (
                  <View key={ann.id} style={{
                    backgroundColor: "#1E293B",
                    borderRadius: 14, padding: 14,
                    borderLeftWidth: 3, borderLeftColor: c.border,
                    gap: 5,
                  }}>
                    <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                      <View style={{ backgroundColor: c.badge, borderRadius: 5, paddingHorizontal: 7, paddingVertical: 2 }}>
                        <Text style={{ fontSize: 10, color: c.badgeTxt, fontWeight: "700" }}>{ANNO_LABELS[ann.type]}</Text>
                      </View>
                      {ann.pinned && (
                        <View style={{ backgroundColor: "#3B0764", borderRadius: 5, paddingHorizontal: 7, paddingVertical: 2 }}>
                          <Text style={{ fontSize: 10, color: "#DDD6FE", fontWeight: "700" }}>📌 Pinned</Text>
                        </View>
                      )}
                    </View>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: "#F8FAFC" }}>{ann.title}</Text>
                    <Text style={{ fontSize: 13, color: "#94A3B8", lineHeight: 19 }}>{ann.message}</Text>
                    <Text style={{ fontSize: 11, color: "#334155" }}>by {ann.adminName}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* ── Recent Uploads section ── */}
        <View style={{ marginBottom: 28 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, marginBottom: 12 }}>
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#475569", textTransform: "uppercase", letterSpacing: 0.8 }}>
              Recent Uploads
            </Text>
            <TouchableOpacity onPress={() => router.push("/(tabs)/library" as any)}>
              <Text style={{ fontSize: 12, color: "#6366F1", fontWeight: "600" }}>See all →</Text>
            </TouchableOpacity>
          </View>

          {/* Subject filter chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 7, paddingBottom: 12 }}>
            {SUBJECTS.map(s => (
              <TouchableOpacity key={s}
                style={{
                  paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20,
                  backgroundColor: activeSubject === s ? "#6366F1" : "#1E293B",
                  borderWidth: 1,
                  borderColor: activeSubject === s ? "#6366F1" : "#334155",
                }}
                onPress={() => setActiveSubject(s)} activeOpacity={0.8}>
                <Text style={{ fontSize: 12, fontWeight: "600", color: activeSubject === s ? "#FFF" : "#64748B" }}>
                  {s}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Docs list — minimal horizontal cards */}
          {filteredDocs.length === 0 ? (
            <View style={{ paddingHorizontal: 20, paddingVertical: 20, alignItems: "center" }}>
              <Text style={{ color: "#334155", fontSize: 13 }}>
                {activeSubject === "All" ? "No documents uploaded yet." : `No ${activeSubject} documents yet.`}
              </Text>
            </View>
          ) : (
            <FlatList
              data={filteredDocs}
              keyExtractor={d => d.id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}
              renderItem={({ item: d }) => {
                const accent = CAT_ACCENT[d.category] ?? "#6366F1";
                const thumb  = pdfThumb(d.fileUrl);
                return (
                  <TouchableOpacity
                    style={{ width: 148, backgroundColor: "#1E293B", borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: "#334155" }}
                    onPress={() => router.push({ pathname: "/document-detail", params: { id: d.id } } as any)}
                    activeOpacity={0.8}>
                    {/* Thumb or icon */}
                    <View style={{ height: 90, backgroundColor: "#0F172A", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                      {thumb ? (
                        <Image source={{ uri: thumb }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                      ) : (
                        <Text style={{ fontSize: 36 }}>
                          {d.category === "notes" ? "📝" : d.category === "books" ? "📗" : "📄"}
                        </Text>
                      )}
                      {/* Category badge overlay */}
                      <View style={{ position: "absolute", top: 7, left: 7, backgroundColor: accent + "DD", borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 }}>
                        <Text style={{ fontSize: 9, fontWeight: "700", color: "#FFF", textTransform: "capitalize" }}>{d.category}</Text>
                      </View>
                    </View>
                    {/* Info */}
                    <View style={{ padding: 10, gap: 3 }}>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: "#F8FAFC" }} numberOfLines={2}>{d.title}</Text>
                      <Text style={{ fontSize: 10, color: "#475569" }} numberOfLines={1}>{d.uploadedByName}</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 }}>
                        <Text style={{ fontSize: 10, color: "#475569" }}>⭐ {d.rating?.toFixed(1) ?? "0.0"}</Text>
                        <Text style={{ fontSize: 10, color: "#475569" }}>{fmtSize(d.fileSize)}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>

        {/* ── Quick Access ── */}
        <View style={{ paddingHorizontal: 20, marginBottom: 24 }}>
          <Text style={{ fontSize: 11, fontWeight: "700", color: "#475569", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 10 }}>
            Quick Access
          </Text>
          <View style={{ gap: 8 }}>
            {[
              { icon: "📚", title: "Browse Library",  desc: "Explore notes, books & papers",  route: "/(tabs)/library" },
              { icon: "👥", title: "Student Corner",  desc: "Chat, groups & workspaces",       route: "/(tabs)/student-corner" },
              { icon: "⬆️", title: "Upload Content",  desc: "Share your study materials",     route: "/(tabs)/upload" },
            ].map(item => (
              <TouchableOpacity key={item.title}
                style={{ backgroundColor: "#1E293B", borderRadius: 14, padding: 14, flexDirection: "row", alignItems: "center", gap: 14, borderWidth: 1, borderColor: "#334155" }}
                onPress={() => router.push(item.route as any)} activeOpacity={0.75}>
                <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: "#0F172A", alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontSize: 20 }}>{item.icon}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: "#F8FAFC" }}>{item.title}</Text>
                  <Text style={{ fontSize: 12, color: "#64748B", marginTop: 1 }}>{item.desc}</Text>
                </View>
                <Text style={{ color: "#334155", fontSize: 18 }}>›</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* ── Tip ── */}
        <View style={{ marginHorizontal: 20, backgroundColor: "#1E293B", borderRadius: 14, padding: 14, borderWidth: 1, borderColor: "#334155", flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
          <Text style={{ fontSize: 18, marginTop: 1 }}>💡</Text>
          <Text style={{ fontSize: 13, color: "#94A3B8", lineHeight: 20, flex: 1 }}>
            Upload study materials to earn <Text style={{ color: "#F8FAFC", fontWeight: "700" }}>+{appSettings.uploadBonus ?? 3} coins</Text> per upload. Use coins to download premium content.
          </Text>
        </View>

      </ScrollView>
    </ScreenContainer>
  );
}
