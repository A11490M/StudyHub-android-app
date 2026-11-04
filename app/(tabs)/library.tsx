import { FlatList, Text, View, TextInput, TouchableOpacity, ActivityIndicator, Alert } from "react-native";
import { Image } from "expo-image";
import { ScreenContainer } from "@/components/screen-container";
import { useRouter } from "expo-router";
import { useState, useEffect, useCallback } from "react";
import { collection, query, where, orderBy, onSnapshot, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Document } from "@/lib/firestore-service";

const CATEGORIES = [
  { key: "All",    icon: "📚" },
  { key: "Notes",  icon: "📝" },
  { key: "Books",  icon: "📗" },
  { key: "Papers", icon: "📄" },
];
const CAT_COLORS: Record<string, string> = { notes: "#6366F1", books: "#10B981", papers: "#F59E0B" };
const CAT_ICONS:  Record<string, string> = { notes: "📝", books: "📗", papers: "📄" };

function pdfThumb(url: string): string | null {
  if (!url || !url.includes("cloudinary.com")) return null;
  if (!url.toLowerCase().includes(".pdf")) return null;
  try {
    // Works for both /raw/upload/ and /image/upload/ base paths
    return url
      .replace("/raw/upload/", "/image/upload/pg_1,f_jpg,w_400,h_560,c_fit/")
      .replace("/image/upload/", "/image/upload/pg_1,f_jpg,w_400,h_560,c_fit/")
      .replace("pg_1,f_jpg,w_400,h_560,c_fit/pg_1,f_jpg,w_400,h_560,c_fit/", "pg_1,f_jpg,w_400,h_560,c_fit/");
  } catch { return null; }
}

async function fetchDocuments(): Promise<Document[]> {
  // Try ordered query first (requires index), fall back to unordered if index missing
  try {
    const snap = await getDocs(query(
      collection(db, "documents"),
      where("visibility", "==", "public"),
      orderBy("createdAt", "desc")
    ));
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Document));
  } catch {
    // Fallback: no orderBy, sort client-side
    const snap = await getDocs(query(
      collection(db, "documents"),
      where("visibility", "==", "public")
    ));
    const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Document));
    docs.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
    return docs;
  }
}

export default function LibraryScreen() {
  const router = useRouter();
  const [search,    setSearch]    = useState("");
  const [category,  setCategory]  = useState("All");
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading,   setLoading]   = useState(true);

  const loadDocs = useCallback(async () => {
    try {
      const docs = await fetchDocuments();
      setDocuments(docs);
    } catch (e: any) {
      Alert.alert("Library Error", e?.message ?? "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => { loadDocs(); }, []);

  // Real-time listener on top of initial load
  useEffect(() => {
    try {
      const q = query(
        collection(db, "documents"),
        where("visibility", "==", "public")
      );
      const unsub = onSnapshot(q,
        snap => {
          const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Document));
          docs.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
          setDocuments(docs);
          setLoading(false);
        },
        err => {
          // Snapshot failed — keep showing whatever fetchDocuments loaded
          console.warn("onSnapshot failed, using static data:", err.message);
        }
      );
      return unsub;
    } catch {
      return () => {};
    }
  }, []);

  const filtered = documents.filter(doc => {
    const matchSearch =
      doc.title.toLowerCase().includes(search.toLowerCase()) ||
      (doc.description || "").toLowerCase().includes(search.toLowerCase());
    const matchCat = category === "All" || doc.category === category.toLowerCase();
    return matchSearch && matchCat;
  });

  const renderCard = ({ item }: { item: Document }) => {
    const accent = CAT_COLORS[item.category] ?? "#6366F1";
    const thumb  = pdfThumb(item.fileUrl);
    return (
      <TouchableOpacity
        className="bg-surface rounded-2xl mb-3 border border-border overflow-hidden"
        onPress={() => router.push({ pathname: "/document-detail", params: { id: item.id } })}
        activeOpacity={0.75}
      >
        <View style={{ height: 3, backgroundColor: accent }} />
        <View style={{ height: 130, backgroundColor: "#0F172A", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
          {thumb ? (
            <Image
              source={{ uri: thumb }}
              style={{ width: "100%", height: "100%" }}
              contentFit="cover"
              transition={250}
              onError={() => {}}
            />
          ) : (
            <Text style={{ fontSize: 52 }}>{CAT_ICONS[item.category] ?? "📄"}</Text>
          )}
          <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 40, backgroundColor: "rgba(15,23,42,0.7)", justifyContent: "flex-end", paddingHorizontal: 10, paddingBottom: 6 }}>
            <Text style={{ fontSize: 11, color: "#94A3B8" }} numberOfLines={1}>📄 {item.fileName}</Text>
          </View>
        </View>
        <View className="p-4 gap-2">
          <View className="flex-row items-start justify-between gap-2">
            <Text className="text-base font-bold text-foreground flex-1" numberOfLines={2}>{item.title}</Text>
            <View className="rounded-full px-2 py-1" style={{ backgroundColor: accent + "25" }}>
              <Text className="text-xs font-bold capitalize" style={{ color: accent }}>{item.category}</Text>
            </View>
          </View>
          {!!item.description && (
            <Text className="text-sm text-muted" numberOfLines={2}>{item.description}</Text>
          )}
          <View className="flex-row items-center justify-between mt-1">
            <View className="flex-row gap-4">
              <Text className="text-xs text-muted">⭐ {item.rating?.toFixed(1) ?? "0.0"}</Text>
              <Text className="text-xs text-muted">⬇️ {item.downloads ?? 0}</Text>
            </View>
            <View className="rounded-full px-3 py-1" style={{ backgroundColor: accent + "25" }}>
              <Text className="text-xs font-bold" style={{ color: accent }}>View →</Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <ScreenContainer>
      <View className="bg-surface border-b border-border px-4 pt-4 pb-4">
        <View className="flex-row justify-between items-center mb-4">
          <View>
            <Text className="text-2xl font-bold text-foreground">Study Library</Text>
            <Text className="text-sm text-muted mt-0.5">Browse notes, books & papers</Text>
          </View>
          <TouchableOpacity className="bg-primary/10 border border-primary/20 rounded-xl px-3 py-2" onPress={() => router.push("/downloads")} activeOpacity={0.8}>
            <Text className="text-base">📥</Text>
          </TouchableOpacity>
        </View>
        <View className="bg-background border border-border rounded-2xl flex-row items-center px-4 gap-2">
          <Text className="text-base">🔍</Text>
          <TextInput placeholder="Search documents..." placeholderTextColor="#9BA1A6" className="flex-1 py-3 text-foreground"
            value={search} onChangeText={setSearch} />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch("")}><Text className="text-muted text-base">✕</Text></TouchableOpacity>
          )}
        </View>
        <View className="flex-row gap-2 mt-3">
          {CATEGORIES.map(cat => (
            <TouchableOpacity key={cat.key}
              className={`flex-1 py-2 rounded-xl border items-center ${category === cat.key ? "bg-primary border-primary" : "bg-background border-border"}`}
              onPress={() => setCategory(cat.key)} activeOpacity={0.8}>
              <Text className="text-sm">{cat.icon}</Text>
              <Text className={`text-xs font-bold mt-0.5 ${category === cat.key ? "text-background" : "text-muted"}`}>{cat.key}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {!loading && (
        <View className="px-4 py-2">
          <Text className="text-xs text-muted">{filtered.length} {filtered.length === 1 ? "document" : "documents"} found</Text>
        </View>
      )}

      {loading ? (
        <View className="flex-1 items-center justify-center gap-3">
          <ActivityIndicator size="large" color="#6366F1" />
          <Text className="text-sm text-muted">Loading library...</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          renderItem={renderCard}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View className="items-center justify-center py-20 gap-3">
              <Text className="text-5xl">{search ? "🔍" : "📭"}</Text>
              <Text className="text-base font-bold text-foreground">{search ? "No results found" : "No documents yet"}</Text>
              <Text className="text-sm text-muted text-center">
                {search ? `No documents match "${search}"` : "Be the first to upload study materials!"}
              </Text>
            </View>
          }
        />
      )}
    </ScreenContainer>
  );
}
