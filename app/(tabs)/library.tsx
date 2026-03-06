import {
  FlatList, Text, View, TextInput,
  ScrollView, ActivityIndicator, Alert, Pressable, Linking, Modal, Image
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useState, useEffect } from "react";
import { useAuthContext } from "@/lib/auth-context";
import { useRouter } from "expo-router";
import {
  subscribeToDocuments, incrementDownloads, deleteDocument,
  formatFileSize, formatTimeAgo, rateDocument, getUserRating,
  addBookmark, removeBookmark, getUserProfile, getUserCoins, spendCoins,
  verifyPassword, reportDocument, type Document
} from "@/lib/firestore-service";
import { showInterstitialAd, getBannerAd, getBannerAdSize, AD_UNITS, DOWNLOAD_COSTS, DEFAULT_DOWNLOAD_COST } from "@/lib/admob";

const CATEGORIES = ["All", "Notes", "Books", "Papers"];
const categoryIcon = (cat: string) => ({ notes: "📝", books: "📗", papers: "📄" }[cat] || "📁");
const subjectColor = (s: string) => ({
  Physics: "#3b82f6", Chemistry: "#10b981", Mathematics: "#f59e0b",
  Biology: "#84cc16", "Computer Science": "#8b5cf6", English: "#ec4899"
}[s] || "#6366f1");

// Cost depends on category - see admob.ts DOWNLOAD_COSTS
const getCost = (cat: string) => DOWNLOAD_COSTS[cat] ?? DEFAULT_DOWNLOAD_COST;

function StarRating({ value, onRate, size = 28 }: { value: number; onRate?: (s: number) => void; size?: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Pressable key={star} onPress={() => onRate?.(star)} disabled={!onRate}
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
          <Text style={{ fontSize: size, opacity: star <= value ? 1 : 0.25 }}>⭐</Text>
        </Pressable>
      ))}
    </View>
  );
}

function DocumentPreview({ fileUrl, fileName }: { fileUrl: string; fileName: string }) {
  const isImage = /\.(png|jpg|jpeg|gif|webp)$/i.test(fileName || "");
  if (isImage) {
    return (
      <View style={{ backgroundColor: "#0f172a", borderRadius: 12, overflow: "hidden", height: 200, marginBottom: 4 }}>
        <Image source={{ uri: fileUrl }} style={{ width: "100%", height: "100%" }} resizeMode="contain" />
      </View>
    );
  }
  const isPdf = fileName?.toLowerCase().endsWith(".pdf");
  return (
    <View style={{ backgroundColor: "#0f172a", borderRadius: 12, padding: 20, alignItems: "center", gap: 10, marginBottom: 4, borderWidth: 1, borderColor: "#334155" }}>
      <Text style={{ fontSize: 48 }}>{isPdf ? "📄" : "📝"}</Text>
      <Text style={{ fontSize: 13, color: "#94a3b8", textAlign: "center" }} numberOfLines={2}>{fileName}</Text>
      <View style={{ backgroundColor: isPdf ? "#ef444422" : "#6366f122", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 4 }}>
        <Text style={{ color: isPdf ? "#ef4444" : "#6366f1", fontSize: 12, fontWeight: "700" }}>{isPdf ? "PDF Document" : "Document"}</Text>
      </View>
      <Text style={{ fontSize: 12, color: "#475569" }}>Tap "Open File" to view full document</Text>
    </View>
  );
}

// Banner Ad component — only renders if AdMob is available
function AdBanner() {
  const BannerAd = getBannerAd(); const BannerAdSize = getBannerAdSize();
  if (!BannerAd) return null;
  try {
    return (
      <View style={{ alignItems: "center", backgroundColor: "#1e293b", paddingVertical: 4 }}>
        <BannerAd unitId={AD_UNITS.BANNER} size={BannerAdSize?.BANNER} requestOptions={{ requestNonPersonalizedAdsOnly: true }} />
      </View>
    );
  } catch (_) { return null; }
}

export default function LibraryScreen() {
  const { user } = useAuthContext();
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [allDocuments, setAllDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDoc, setSelectedDoc] = useState<Document | null>(null);
  const [userRating, setUserRating] = useState(0);
  const [ratingLoading, setRatingLoading] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  const [bookmarkLoading, setBookmarkLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"all" | "bookmarks">("all");
  const [userCoins, setUserCoins] = useState(0);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordDoc, setPasswordDoc] = useState<Document | null>(null);
  const [showPasswordText, setShowPasswordText] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordChecking, setPasswordChecking] = useState(false);

  useEffect(() => {
    return subscribeToDocuments((docs) => { setAllDocuments(docs); setLoading(false); });
  }, []);

  useEffect(() => {
    if (!user || user.isAnonymous) return;
    getUserProfile(user.uid).then((p) => {
      if (p?.bookmarks) setBookmarks(new Set(p.bookmarks));
    });
    getUserCoins(user.uid).then(setUserCoins);
  }, [user?.uid]);

  useEffect(() => {
    if (selectedDoc && user) {
      setUserRating(0);
      getUserRating(selectedDoc.id, user.uid).then(setUserRating);
    }
  }, [selectedDoc?.id, user?.uid]);

  const handleRate = async (stars: number) => {
    if (!user || !selectedDoc || ratingLoading) return;
    setRatingLoading(true);
    try {
      await rateDocument(selectedDoc.id, user.uid, stars);
      setUserRating(stars);
      Alert.alert("Rated! ⭐", `You gave this ${stars} star${stars > 1 ? "s" : ""}.`);
    } catch (_) { Alert.alert("Error", "Could not save rating."); }
    finally { setRatingLoading(false); }
  };

  const handleToggleBookmark = async (docId: string) => {
    if (!user || user.isAnonymous) { Alert.alert("Sign In", "Sign in to bookmark documents."); return; }
    setBookmarkLoading(true);
    try {
      if (bookmarks.has(docId)) {
        await removeBookmark(user.uid, docId);
        setBookmarks((prev) => { const s = new Set(prev); s.delete(docId); return s; });
      } else {
        await addBookmark(user.uid, docId);
        setBookmarks((prev) => new Set([...prev, docId]));
      }
    } catch (_) {}
    finally { setBookmarkLoading(false); }
  };

  const handleDownload = async (docItem: Document) => {
    if (!user) return;

    // Check if user has enough coins (guests always pay — nudge to sign up)
    if (user.isAnonymous) {
      Alert.alert(
        "Sign In to Download 🪙",
        "Create a free account to get 10 welcome coins and download documents!\n\nGuests can browse but not download.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Sign In", onPress: () => router.replace("/login") }
        ]
      );
      return;
    }

    // Check coin balance (with timeout)
    const coins = await Promise.race([
      getUserCoins(user.uid),
      new Promise<number>(resolve => setTimeout(() => resolve(0), 6000))
    ]);
    setUserCoins(coins);
    if (coins < getCost(docItem.category)) {
      Alert.alert(
        "Not enough coins 🪙",
        `You need ${getCost(docItem.category)} coins to download.\n\nYou have ${coins} coins.\n\nEarn coins by uploading documents or buy a pack!`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "🪙 Get Coins", onPress: () => router.push("/coin-store") }
        ]
      );
      return;
    }

    if (docItem.isPasswordProtected) {
      setPasswordDoc(docItem);
      setPasswordInput("");
      setPasswordError("");
      setShowPasswordModal(true);
      return;
    }
    await openFile(docItem);
  };

  const openFile = async (docItem: Document) => {
    if (!user || user.isAnonymous) return;
    setDownloading(docItem.id);
    try {
      // Deduct coin
      const spent = await Promise.race([
        spendCoins(user.uid, getCost(docItem.category), "download"),
        new Promise<boolean>(resolve => setTimeout(() => resolve(false), 8000))
      ]);
      if (!spent) {
        Alert.alert("Not enough coins 🪙", "Buy more coins to continue downloading.", [
          { text: "Get Coins", onPress: () => router.push("/coin-store") },
          { text: "Cancel", style: "cancel" }
        ]);
        return;
      }
      setUserCoins((c) => Math.max(0, c - getCost(docItem.category)));

      // Show interstitial ad before opening file (revenue!)
      await showInterstitialAd();

      if (!docItem.fileUrl) { Alert.alert("No file", "No file attached."); return; }
      await Linking.openURL(docItem.fileUrl);
      await incrementDownloads(docItem.id);
    } catch (_) { Alert.alert("Error", "Failed to open file."); }
    finally { setDownloading(null); }
  };

  const handlePasswordSubmit = async () => {
    if (!passwordDoc) return;
    setPasswordChecking(true);
    try {
      const ok = await verifyPassword(passwordInput.trim(), passwordDoc.passwordHash || "");
      if (ok) {
        setShowPasswordModal(false);
        setPasswordInput("");
        setPasswordError("");
        await openFile(passwordDoc);
      } else {
        setPasswordError("❌ Incorrect password. Please try again.");
      }
    } catch (_) {
      setPasswordError("❌ Error checking password.");
    } finally { setPasswordChecking(false); }
  };

  const handleDelete = (docItem: Document) => {
    Alert.alert("Delete Document", `Delete "${docItem.title}"? This cannot be undone.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete", style: "destructive", onPress: async () => {
          try {
            await deleteDocument(docItem.id, user!.uid);
            if (selectedDoc?.id === docItem.id) setSelectedDoc(null);
          } catch (_) { Alert.alert("Error", "Could not delete."); }
        }
      }
    ]);
  };

  const displayedDocuments = (() => {
    let docs = activeTab === "bookmarks" ? allDocuments.filter((d) => bookmarks.has(d.id)) : allDocuments;
    if (selectedCategory !== "All") docs = docs.filter((d) => d.category === selectedCategory.toLowerCase());
    const q = searchQuery.toLowerCase();
    if (q) docs = docs.filter((d) => d.title?.toLowerCase().includes(q) || d.subject?.toLowerCase().includes(q) || d.description?.toLowerCase().includes(q));
    return docs;
  })();

  // ── Detail View ───────────────────────────────────────────────────────────────
  if (selectedDoc) {
    const color = subjectColor(selectedDoc.subject);
    const isOwner = user?.uid === selectedDoc.uploadedBy;
    const isBookmarked = bookmarks.has(selectedDoc.id);
    const isDownloading = downloading === selectedDoc.id;

    return (
      <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 16, borderBottomWidth: 1, borderBottomColor: "#1e293b" }}>
          <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 })} onPress={() => setSelectedDoc(null)}>
            <Text style={{ color: "#94a3b8", fontWeight: "700" }}>← Back</Text>
          </Pressable>
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#f1f5f9", flex: 1 }} numberOfLines={1}>{selectedDoc.title}</Text>
          <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 })}
            onPress={() => handleToggleBookmark(selectedDoc.id)} disabled={bookmarkLoading}>
            <Text style={{ fontSize: 18 }}>{isBookmarked ? "🔖" : "📑"}</Text>
          </Pressable>
          {/* Share button */}
          <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 })}
            onPress={() => {
              const deepLink = `studyhub://document/${selectedDoc.id}`;
              const shareText = `📚 Check out "${selectedDoc.title}" on StudyHub!\n${deepLink}`;
              import("react-native").then(({ Share }) => Share.share({ message: shareText, title: selectedDoc.title }));
            }}>
            <Text style={{ fontSize: 16 }}>🔗</Text>
          </Pressable>

          {/* Report button (non-owners) */}
          {!isOwner && (
            <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 })}
              onPress={() => {
                Alert.alert("Report Document", "Why are you reporting this document?", [
                  { text: "Inappropriate content", onPress: () => { if (user) reportDocument(selectedDoc.id, user.uid, "inappropriate").then(() => Alert.alert("✅ Reported", "Thank you! We'll review this document.")); } },
                  { text: "Wrong information",     onPress: () => { if (user) reportDocument(selectedDoc.id, user.uid, "wrong_info").then(() => Alert.alert("✅ Reported", "Thank you for the feedback!")); } },
                  { text: "Duplicate content",     onPress: () => { if (user) reportDocument(selectedDoc.id, user.uid, "duplicate").then(() => Alert.alert("✅ Reported", "We'll look into it.")); } },
                  { text: "Cancel", style: "cancel" },
                ]);
              }}>
              <Text style={{ fontSize: 16 }}>🚩</Text>
            </Pressable>
          )}

          {isOwner && (
            <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#450a0a" : "#7f1d1d22", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: "#7f1d1d44" })} onPress={() => handleDelete(selectedDoc)}>
              <Text style={{ color: "#ef4444", fontSize: 13, fontWeight: "700" }}>🗑</Text>
            </Pressable>
          )}
        </View>

        <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} showsVerticalScrollIndicator={false}>
          <DocumentPreview fileUrl={selectedDoc.fileUrl} fileName={selectedDoc.fileName} />

          {/* Ad Banner */}
          <AdBanner />

          <View style={{ backgroundColor: "#1e293b", borderRadius: 20, padding: 20, alignItems: "center", gap: 10, borderWidth: 1, borderColor: "#334155" }}>
            <Text style={{ fontSize: 20, fontWeight: "800", color: "#f1f5f9", textAlign: "center" }}>{selectedDoc.title}</Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              <View style={{ backgroundColor: color + "22", paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20 }}>
                <Text style={{ color, fontWeight: "700" }}>{selectedDoc.subject}</Text>
              </View>
              {selectedDoc.isPasswordProtected && (
                <View style={{ backgroundColor: "#f59e0b22", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 }}>
                  <Text style={{ color: "#f59e0b", fontWeight: "700", fontSize: 13 }}>🔐 Protected</Text>
                </View>
              )}
            </View>
            <Text style={{ color: "#64748b", fontSize: 13 }}>By {selectedDoc.uploadedByName} • {formatTimeAgo(selectedDoc.createdAt)}</Text>
          </View>

          <View style={{ backgroundColor: "#1e293b", borderRadius: 16, padding: 20, flexDirection: "row", justifyContent: "space-around", borderWidth: 1, borderColor: "#334155" }}>
            {[
              { label: "Rating",    value: selectedDoc.rating?.toFixed(1) || "0.0" },
              { label: "Downloads", value: String(selectedDoc.downloads || 0) },
              { label: "Size",      value: formatFileSize(selectedDoc.fileSize) },
            ].map((stat) => (
              <View key={stat.label} style={{ alignItems: "center", gap: 4 }}>
                <Text style={{ fontSize: 20, fontWeight: "800", color: "#f1f5f9" }}>{stat.value}</Text>
                <Text style={{ fontSize: 12, color: "#64748b" }}>{stat.label}</Text>
              </View>
            ))}
          </View>

          {selectedDoc.description ? (
            <View style={{ backgroundColor: "#1e293b", borderRadius: 16, padding: 20, borderWidth: 1, borderColor: "#334155" }}>
              <Text style={{ fontSize: 15, fontWeight: "700", color: "#f1f5f9", marginBottom: 8 }}>About</Text>
              <Text style={{ fontSize: 15, color: "#94a3b8", lineHeight: 22 }}>{selectedDoc.description}</Text>
            </View>
          ) : null}

          {/* Coin cost */}
          {!user?.isAnonymous && (
            <View style={{ backgroundColor: "#f59e0b11", borderRadius: 14, padding: 14, flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderColor: "#f59e0b33" }}>
              <Text style={{ fontSize: 24 }}>🪙</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#f1f5f9" }}>Download costs {getCost(selectedDoc.category)} coins</Text>
                <Text style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>You have {userCoins} coins</Text>
              </View>
              <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#d97706" : "#f59e0b", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 })}
                onPress={() => router.push("/coin-store")}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#000" }}>Get Coins</Text>
              </Pressable>
            </View>
          )}

          <View style={{ backgroundColor: "#1e293b", borderRadius: 16, padding: 20, gap: 12, borderWidth: 1, borderColor: "#334155" }}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: "#f1f5f9" }}>Rate This Document</Text>
            {user?.isAnonymous
              ? <Text style={{ color: "#64748b", fontSize: 14 }}>Sign in to rate</Text>
              : <>
                  <StarRating value={userRating} onRate={ratingLoading ? undefined : handleRate} />
                  <Text style={{ color: "#64748b", fontSize: 13 }}>{userRating > 0 ? `Your rating: ${userRating} ⭐` : "Tap a star to rate"}</Text>
                  {ratingLoading && <ActivityIndicator color="#6366f1" size="small" />}
                </>
            }
          </View>

          <Pressable
            style={({ pressed }) => ({ backgroundColor: pressed ? "#4f46e5" : "#6366f1", borderRadius: 14, paddingVertical: 16, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 10 })}
            onPress={() => handleDownload(selectedDoc)}
            disabled={isDownloading}
          >
            {isDownloading
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text style={{ fontSize: 16, fontWeight: "700", color: "#fff" }}>
                  {selectedDoc.isPasswordProtected ? "🔐 Unlock & Download" : `⬇️  Download (${getCost(selectedDoc.category)} 🪙)`}
                </Text>
            }
          </Pressable>
        </ScrollView>

        {/* Password Modal */}
        <Modal visible={showPasswordModal} transparent animationType="fade">
          <View style={{ flex: 1, backgroundColor: "#00000099", alignItems: "center", justifyContent: "center", padding: 32 }}>
            <View style={{ backgroundColor: "#1e293b", borderRadius: 24, padding: 28, width: "100%", gap: 16, borderWidth: 1, borderColor: "#f59e0b44" }}>
              <Text style={{ fontSize: 32, textAlign: "center" }}>🔐</Text>
              <Text style={{ fontSize: 20, fontWeight: "800", color: "#f1f5f9", textAlign: "center" }}>Password Required</Text>
              <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#0f172a", borderRadius: 12, borderWidth: 1, borderColor: passwordError ? "#ef4444" : "#334155", paddingHorizontal: 14 }}>
                <TextInput
                  style={{ flex: 1, color: "#f1f5f9", paddingVertical: 14, fontSize: 15 }}
                  placeholder="Enter password..."
                  placeholderTextColor="#475569"
                  value={passwordInput}
                  onChangeText={(t) => { setPasswordInput(t); setPasswordError(""); }}
                  secureTextEntry={!showPasswordText}
                  autoFocus
                />
                <Pressable onPress={() => setShowPasswordText(!showPasswordText)}>
                  <Text style={{ fontSize: 18 }}>{showPasswordText ? "🙈" : "👁️"}</Text>
                </Pressable>
              </View>
              {passwordError ? <Text style={{ color: "#ef4444", fontSize: 13, textAlign: "center" }}>{passwordError}</Text> : null}
              <View style={{ flexDirection: "row", gap: 12 }}>
                <Pressable style={({ pressed }) => ({ flex: 1, backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 12, paddingVertical: 14, alignItems: "center", borderWidth: 1, borderColor: "#334155" })}
                  onPress={() => { setShowPasswordModal(false); setPasswordInput(""); setPasswordError(""); }}>
                  <Text style={{ color: "#64748b", fontWeight: "600" }}>Cancel</Text>
                </Pressable>
                <Pressable style={({ pressed }) => ({ flex: 1, backgroundColor: passwordChecking ? "#334155" : pressed ? "#d97706" : "#f59e0b", borderRadius: 12, paddingVertical: 14, alignItems: "center" })}
                  onPress={handlePasswordSubmit} disabled={!passwordInput.trim() || passwordChecking}>
                  {passwordChecking ? <ActivityIndicator color="#fff" size="small" /> : <Text style={{ color: "#000", fontWeight: "700" }}>Unlock 🔓</Text>}
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </ScreenContainer>
    );
  }

  // ── List View ─────────────────────────────────────────────────────────────────
  return (
    <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
      <View style={{ flex: 1, padding: 16, gap: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <View>
            <Text style={{ fontSize: 26, fontWeight: "800", color: "#f1f5f9" }}>Study Library</Text>
            <Text style={{ fontSize: 14, color: "#64748b", marginTop: 2 }}>{loading ? "Loading..." : `${displayedDocuments.length} materials`}</Text>
          </View>
          {!user?.isAnonymous && (
            <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#d97706" : "#f59e0b22", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, flexDirection: "row", gap: 6, alignItems: "center", borderWidth: 1, borderColor: "#f59e0b55" })}
              onPress={() => router.push("/coin-store")}>
              <Text style={{ fontSize: 16 }}>🪙</Text>
              <Text style={{ color: "#f59e0b", fontWeight: "800", fontSize: 15 }}>{userCoins}</Text>
            </Pressable>
          )}
        </View>

        {/* Ad Banner on list view */}
        <AdBanner />

        <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#1e293b", borderRadius: 12, borderWidth: 1, borderColor: "#334155", paddingHorizontal: 14 }}>
          <Text style={{ fontSize: 18, marginRight: 8 }}>🔍</Text>
          <TextInput placeholder="Search documents, subjects..." placeholderTextColor="#475569"
            style={{ flex: 1, color: "#f1f5f9", paddingVertical: 12, fontSize: 15 }}
            value={searchQuery} onChangeText={setSearchQuery} />
          {searchQuery.length > 0 && <Pressable onPress={() => setSearchQuery("")}><Text style={{ color: "#475569", fontSize: 20 }}>✕</Text></Pressable>}
        </View>

        <View style={{ flexDirection: "row", backgroundColor: "#1e293b", borderRadius: 12, padding: 4 }}>
          {[{ key: "all", label: "📚 All" }, { key: "bookmarks", label: `🔖 Saved (${bookmarks.size})` }].map((tab) => (
            <Pressable key={tab.key} style={{ flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: "center", backgroundColor: activeTab === tab.key ? "#6366f1" : "transparent" }}
              onPress={() => setActiveTab(tab.key as any)}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: activeTab === tab.key ? "#fff" : "#64748b" }}>{tab.label}</Text>
            </Pressable>
          ))}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {CATEGORIES.map((cat) => (
              <Pressable key={cat} style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: selectedCategory === cat ? "#6366f1" : pressed ? "#263548" : "#1e293b", borderWidth: 1, borderColor: selectedCategory === cat ? "#6366f1" : "#334155" })}
                onPress={() => setSelectedCategory(cat)}>
                <Text style={{ fontSize: 14, fontWeight: "600", color: selectedCategory === cat ? "#fff" : "#94a3b8" }}>
                  {cat === "All" ? "📚 All" : cat === "Notes" ? "📝 Notes" : cat === "Books" ? "📗 Books" : "📄 Papers"}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>

        {loading ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><ActivityIndicator size="large" color="#6366f1" /></View>
        ) : (
          <FlatList
            data={displayedDocuments}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const color = subjectColor(item.subject);
              const isOwner = user?.uid === item.uploadedBy;
              const isBookmarked = bookmarks.has(item.id);
              return (
                <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#263548" : "#1e293b", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: "#334155" })}
                  onPress={() => setSelectedDoc(item)}>
                  <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                    <View style={{ width: 46, height: 46, borderRadius: 12, backgroundColor: color + "22", alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ fontSize: 22 }}>{categoryIcon(item.category)}</Text>
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Text style={{ fontSize: 15, fontWeight: "700", color: "#f1f5f9", flex: 1 }} numberOfLines={1}>{item.title}</Text>
                        {item.isPasswordProtected && <Text style={{ fontSize: 13 }}>🔐</Text>}
                        {isBookmarked && <Text style={{ fontSize: 13 }}>🔖</Text>}
                        {isOwner && <Text style={{ fontSize: 11, color: "#6366f1", fontWeight: "700" }}>Mine</Text>}
                      </View>
                      <Text style={{ fontSize: 13, color: "#64748b" }} numberOfLines={1}>{item.description}</Text>
                      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 2 }}>
                        <View style={{ backgroundColor: color + "22", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 }}>
                          <Text style={{ fontSize: 11, fontWeight: "600", color }}>{item.subject}</Text>
                        </View>
                        <Text style={{ fontSize: 11, color: "#475569" }}>⭐ {item.rating?.toFixed(1) || "0.0"}</Text>
                        <Text style={{ fontSize: 11, color: "#475569" }}>↓ {item.downloads || 0}</Text>
                        <Text style={{ fontSize: 11, color: "#f59e0b" }}>🪙 {getCost(item.category)}</Text>
                      </View>
                    </View>
                  </View>
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                    <Pressable style={({ pressed }) => ({ flex: 2, backgroundColor: pressed ? "#4f46e5" : "#6366f1", borderRadius: 10, paddingVertical: 10, alignItems: "center" })} onPress={() => setSelectedDoc(item)}>
                      <Text style={{ fontSize: 13, fontWeight: "600", color: "#fff" }}>View Details</Text>
                    </Pressable>
                    <Pressable style={({ pressed }) => ({ paddingHorizontal: 14, backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 10, paddingVertical: 10, alignItems: "center", borderWidth: 1, borderColor: "#334155" })}
                      onPress={() => handleToggleBookmark(item.id)} disabled={bookmarkLoading}>
                      <Text style={{ fontSize: 16 }}>{isBookmarked ? "🔖" : "📑"}</Text>
                    </Pressable>
                    {isOwner && (
                      <Pressable style={({ pressed }) => ({ flex: 1, backgroundColor: pressed ? "#450a0a" : "#7f1d1d22", borderRadius: 10, paddingVertical: 10, alignItems: "center", borderWidth: 1, borderColor: "#7f1d1d44" })}
                        onPress={() => handleDelete(item)}>
                        <Text style={{ fontSize: 13, fontWeight: "600", color: "#ef4444" }}>🗑</Text>
                      </Pressable>
                    )}
                  </View>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <View style={{ alignItems: "center", paddingVertical: 48 }}>
                <Text style={{ fontSize: 40 }}>{activeTab === "bookmarks" ? "🔖" : "📭"}</Text>
                <Text style={{ color: "#64748b", marginTop: 12, fontSize: 16 }}>
                  {activeTab === "bookmarks" ? "No bookmarks yet" : searchQuery ? "No results found" : "No documents yet"}
                </Text>
              </View>
            }
          />
        )}
      </View>
    </ScreenContainer>
  );
}
