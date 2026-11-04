import {
  View, Text, TouchableOpacity, ScrollView,
  ActivityIndicator, Alert, BackHandler, TextInput, Modal,
} from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState, useEffect } from "react";
import { getDocumentById, incrementDocumentDownloads, type Document } from "@/lib/firestore-service";
import { downloadFile, saveDownloadedFileMetadata, isFileDownloaded, formatFileSize, type DownloadProgress } from "@/lib/download-service";
import { SafeAreaView } from "react-native-safe-area-context";

const CAT_COLORS: Record<string, { bg: string; text: string; accent: string }> = {
  notes:  { bg: "#1E3A5F", text: "#93C5FD", accent: "#6366F1" },
  books:  { bg: "#14532D", text: "#86EFAC", accent: "#10B981" },
  papers: { bg: "#431407", text: "#FED7AA", accent: "#F59E0B" },
};

function pdfThumb(url: string): string | null {
  if (!url || !url.includes("cloudinary.com")) return null;
  if (!url.toLowerCase().includes(".pdf")) return null;
  try {
    return url
      .replace("/raw/upload/", "/image/upload/pg_1,f_jpg,w_600,h_840,c_fit/")
      .replace("/image/upload/", "/image/upload/pg_1,f_jpg,w_600,h_840,c_fit/")
      .replace("pg_1,f_jpg,w_600,h_840,c_fit/pg_1,f_jpg,w_600,h_840,c_fit/", "pg_1,f_jpg,w_600,h_840,c_fit/");
  } catch { return null; }
}

export default function DocumentDetailScreen() {
  const { id }   = useLocalSearchParams();
  const router   = useRouter();

  const [doc,         setDoc]         = useState<Document | null>(null);
  const [loading,     setLoading]     = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [progress,    setProgress]    = useState<DownloadProgress | null>(null);
  const [downloaded,  setDownloaded]  = useState(false);
  const [rating,      setRating]      = useState(0);
  const [thumbErr,    setThumbErr]    = useState(false);
  const [previewModal, setPreviewModal] = useState(false);

  // Private doc unlock
  const [pwdModal, setPwdModal] = useState(false);
  const [pwdInput, setPwdInput] = useState("");
  const [pwdError, setPwdError] = useState("");
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { router.back(); return true; });
    return () => sub.remove();
  }, [router]);

  useEffect(() => {
    if (typeof id !== "string") return;
    (async () => {
      try {
        const d = await getDocumentById(id);
        setDoc(d);
        setRating(d?.rating || 0);
        const dl = await isFileDownloaded(id);
        setDownloaded(dl);
        if (d?.visibility === "private" && !dl) setPwdModal(true);
        else setUnlocked(true);
      } catch { Alert.alert("Error", "Failed to load document"); }
      finally { setLoading(false); }
    })();
  }, [id]);

  const handleUnlock = () => {
    if (!(doc as any)?.password) { setUnlocked(true); setPwdModal(false); return; }
    if (pwdInput.trim() === (doc as any).password) {
      setUnlocked(true); setPwdModal(false); setPwdError("");
    } else {
      setPwdError("Incorrect password. Try again.");
    }
  };

  const handleDownload = async () => {
    if (!doc) return;
    if (!unlocked) { setPwdModal(true); return; }
    try {
      setDownloading(true);
      setProgress({ progress: 0, bytesDownloaded: 0, totalBytes: doc.fileSize, status: "downloading" });
      const path = await downloadFile(doc.fileUrl, doc.fileName, p => setProgress(p));
      await saveDownloadedFileMetadata(doc.id, doc.fileName, doc.fileSize, path, doc.fileUrl);
      await incrementDocumentDownloads(doc.id);
      setDownloaded(true);
      setDoc(d => d ? { ...d, downloads: (d.downloads || 0) + 1 } : d);
      Alert.alert("✅ Downloaded!", "Saved to your device.");
    } catch { Alert.alert("Error", "Download failed. Try again."); }
    finally { setDownloading(false); setProgress(null); }
  };

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#0F172A", alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="large" color="#6366F1" />
        <Text style={{ color: "#94A3B8", marginTop: 12 }}>Loading...</Text>
      </SafeAreaView>
    );
  }
  if (!doc) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#0F172A", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <Text style={{ fontSize: 48, marginBottom: 16 }}>😕</Text>
        <Text style={{ fontSize: 18, fontWeight: "700", color: "#FFF", marginBottom: 8 }}>Document Not Found</Text>
        <TouchableOpacity style={{ backgroundColor: "#6366F1", borderRadius: 14, paddingHorizontal: 24, paddingVertical: 14 }} onPress={() => router.back()}>
          <Text style={{ color: "#FFF", fontWeight: "700" }}>← Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const colors    = CAT_COLORS[doc.category] ?? CAT_COLORS.notes;
  const thumb     = pdfThumb(doc.fileUrl);
  const isPrivate = doc.visibility === "private";

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0F172A" }}>

      {/* Password modal */}
      <Modal visible={pwdModal} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.88)", alignItems: "center", justifyContent: "center", padding: 28 }}>
          <View style={{ backgroundColor: "#1E293B", borderRadius: 22, padding: 24, width: "100%", gap: 14 }}>
            <Text style={{ fontSize: 40, textAlign: "center" }}>🔒</Text>
            <Text style={{ fontSize: 20, fontWeight: "800", color: "#FFF", textAlign: "center" }}>Private Document</Text>
            <Text style={{ fontSize: 13, color: "#94A3B8", textAlign: "center", lineHeight: 20 }}>
              Enter the password set by the uploader to access this document.
            </Text>
            <TextInput
              style={{ backgroundColor: "#0F172A", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, color: "#FFF", fontSize: 16, borderWidth: 1.5, borderColor: pwdError ? "#EF4444" : "#334155" }}
              placeholder="Enter password..."
              placeholderTextColor="#475569"
              value={pwdInput}
              onChangeText={t => { setPwdInput(t); setPwdError(""); }}
              secureTextEntry
              autoCapitalize="none"
              onSubmitEditing={handleUnlock}
            />
            {pwdError ? <Text style={{ fontSize: 12, color: "#EF4444", textAlign: "center" }}>{pwdError}</Text> : null}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <TouchableOpacity style={{ flex: 1, backgroundColor: "#334155", borderRadius: 12, padding: 14, alignItems: "center" }}
                onPress={() => { setPwdModal(false); router.back(); }}>
                <Text style={{ color: "#94A3B8", fontWeight: "600" }}>Go Back</Text>
              </TouchableOpacity>
              <TouchableOpacity style={{ flex: 1, backgroundColor: "#6366F1", borderRadius: 12, padding: 14, alignItems: "center" }}
                onPress={handleUnlock}>
                <Text style={{ color: "#FFF", fontWeight: "700" }}>Unlock 🔓</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Top bar */}
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, backgroundColor: "#1E293B", borderBottomWidth: 1, borderBottomColor: "#334155", gap: 12 }}>
        <TouchableOpacity style={{ width: 40, height: 40, backgroundColor: "#0F172A", borderRadius: 12, alignItems: "center", justifyContent: "center" }} onPress={() => router.back()}>
          <Text style={{ fontSize: 18 }}>←</Text>
        </TouchableOpacity>
        <Text style={{ fontSize: 15, fontWeight: "700", color: "#FFF", flex: 1 }} numberOfLines={1}>{doc.title}</Text>
        <View style={{ backgroundColor: colors.bg, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 100 }}>
          <Text style={{ fontSize: 11, fontWeight: "700", color: colors.text, textTransform: "capitalize" }}>{doc.category}</Text>
        </View>
        {isPrivate && (
          <View style={{ backgroundColor: "#334155", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
            <Text style={{ fontSize: 10, color: "#94A3B8" }}>🔒</Text>
          </View>
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>

        {/* PDF Preview */}
        <View style={{ margin: 16, borderRadius: 20, overflow: "hidden", backgroundColor: "#1E293B" }}>
          {thumb && !thumbErr ? (
            <TouchableOpacity activeOpacity={0.92} onPress={() => setPreviewModal(true)}>
              <Image
                source={{ uri: thumb }}
                style={{ width: "100%", height: 260 }}
                contentFit="contain"
                transition={300}
                onError={() => setThumbErr(true)}
              />
              <View style={{ backgroundColor: "rgba(0,0,0,0.6)", paddingVertical: 9, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
                <Text style={{ fontSize: 11, color: "#94A3B8" }}>Page 1 preview</Text>
                <Text style={{ fontSize: 11, color: "#6366F1", fontWeight: "600" }}>· Tap to expand</Text>
              </View>
            </TouchableOpacity>
          ) : (
            <View style={{ height: 160, alignItems: "center", justifyContent: "center", gap: 10 }}>
              <Text style={{ fontSize: 52 }}>{doc.category === "notes" ? "📝" : doc.category === "books" ? "📗" : "📄"}</Text>
              <Text style={{ fontSize: 15, fontWeight: "700", color: "#FFF", textAlign: "center", paddingHorizontal: 20 }}>{doc.title}</Text>
              <Text style={{ fontSize: 12, color: "#64748B" }}>by {doc.uploadedByName}</Text>
            </View>
          )}
        </View>

        <View style={{ paddingHorizontal: 16, gap: 14 }}>

          {/* Stats */}
          <View style={{ flexDirection: "row", gap: 10 }}>
            {[
              { label: "⭐ Rating",    val: doc.rating?.toFixed(1) ?? "0.0" },
              { label: "⬇️ Downloads", val: String(doc.downloads ?? 0) },
              { label: "📦 Size",      val: formatFileSize(doc.fileSize) },
            ].map(s => (
              <View key={s.label} style={{ flex: 1, backgroundColor: "#1E293B", borderRadius: 14, padding: 12, alignItems: "center", borderWidth: 1, borderColor: "#334155" }}>
                <Text style={{ fontSize: 18, fontWeight: "800", color: "#FFF" }}>{s.val}</Text>
                <Text style={{ fontSize: 11, color: "#64748B", marginTop: 2 }}>{s.label}</Text>
              </View>
            ))}
          </View>

          {/* Description */}
          {!!doc.description && (
            <View style={{ backgroundColor: "#1E293B", borderRadius: 16, padding: 16, borderWidth: 1, borderColor: "#334155" }}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: "#64748B", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>Description</Text>
              <Text style={{ fontSize: 14, color: "#CBD5E1", lineHeight: 22 }}>{doc.description}</Text>
            </View>
          )}

          {/* File details */}
          <View style={{ backgroundColor: "#1E293B", borderRadius: 16, padding: 16, borderWidth: 1, borderColor: "#334155", gap: 10 }}>
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#64748B", textTransform: "uppercase", letterSpacing: 0.5 }}>File Details</Text>
            {[
              { label: "File Name", value: doc.fileName },
              { label: "Subject",   value: (doc as any).subject || "General" },
              { label: "Uploaded",  value: (doc as any).createdAt?.toDate?.()?.toLocaleDateString?.() ?? "—" },
            ].map(item => (
              <View key={item.label} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontSize: 13, color: "#64748B" }}>{item.label}</Text>
                <Text style={{ fontSize: 13, fontWeight: "600", color: "#CBD5E1", maxWidth: "60%", textAlign: "right" }} numberOfLines={1}>{item.value}</Text>
              </View>
            ))}
          </View>

          {/* Rating */}
          <View style={{ backgroundColor: "#1E293B", borderRadius: 16, padding: 16, borderWidth: 1, borderColor: "#334155" }}>
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#64748B", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 12 }}>Rate This Document</Text>
            <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
              {[1, 2, 3, 4, 5].map(star => (
                <TouchableOpacity key={star} onPress={() => setRating(star)} activeOpacity={0.7}>
                  <Text style={{ fontSize: 34 }}>{star <= rating ? "⭐" : "☆"}</Text>
                </TouchableOpacity>
              ))}
              {rating > 0 && <Text style={{ fontSize: 13, color: "#64748B", marginLeft: 4 }}>{rating}/5</Text>}
            </View>
          </View>

          {/* Download progress */}
          {progress?.status === "downloading" && (
            <View style={{ backgroundColor: "#1E3A5F", borderRadius: 16, padding: 16, borderWidth: 1, borderColor: "#2563EB", gap: 10 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#93C5FD" }}>Downloading...</Text>
                <Text style={{ fontSize: 14, color: "#60A5FA" }}>{progress.progress}%</Text>
              </View>
              <View style={{ height: 8, backgroundColor: "#1D4ED8", borderRadius: 100, overflow: "hidden" }}>
                <View style={{ height: "100%", backgroundColor: "#3B82F6", width: `${progress.progress}%`, borderRadius: 100 }} />
              </View>
            </View>
          )}

          {/* Download button */}
          <TouchableOpacity
            style={{
              backgroundColor: downloaded ? "#166534" : isPrivate && !unlocked ? "#78350F" : "#6366F1",
              borderRadius: 16, paddingVertical: 18, alignItems: "center", justifyContent: "center",
              opacity: downloading ? 0.7 : 1,
            }}
            onPress={handleDownload} disabled={downloading} activeOpacity={0.85}>
            {downloading
              ? <ActivityIndicator color="#FFF" />
              : <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFF" }}>
                  {downloaded
                    ? "✓ Already Downloaded"
                    : isPrivate && !unlocked
                      ? "🔒 Enter Password to Download"
                      : "⬇️ Download Document"
                  }
                </Text>
            }
          </TouchableOpacity>

        </View>
      </ScrollView>

      {/* ── FULL SCREEN PREVIEW MODAL ── */}
      {thumb && (
        <Modal visible={previewModal} transparent animationType="fade">
          <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.96)", alignItems: "center", justifyContent: "center" }}>
            {/* Close */}
            <TouchableOpacity
              style={{ position: "absolute", top: 52, right: 20, zIndex: 10, backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 20, width: 40, height: 40, alignItems: "center", justifyContent: "center" }}
              onPress={() => setPreviewModal(false)}>
              <Text style={{ color: "#FFF", fontSize: 18, fontWeight: "700" }}>✕</Text>
            </TouchableOpacity>
            <Image
              source={{ uri: thumb }}
              style={{ width: "92%", height: "72%" }}
              contentFit="contain"
            />
            {/* File info strip */}
            <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: "#1E293B", padding: 20, gap: 6 }}>
              <Text style={{ fontSize: 15, fontWeight: "700", color: "#F8FAFC" }} numberOfLines={1}>{doc.title}</Text>
              <View style={{ flexDirection: "row", gap: 16 }}>
                <Text style={{ fontSize: 12, color: "#64748B" }}>📁 {doc.category}</Text>
                <Text style={{ fontSize: 12, color: "#64748B" }}>📦 {doc.fileSize < 1048576 ? (doc.fileSize/1024).toFixed(0)+" KB" : (doc.fileSize/1048576).toFixed(1)+" MB"}</Text>
                <Text style={{ fontSize: 12, color: "#64748B" }}>⬇️ {doc.downloads ?? 0} downloads</Text>
              </View>
              <Text style={{ fontSize: 11, color: "#334155" }}>Page 1 of document · Download to read full file</Text>
            </View>
          </View>
        </Modal>
      )}

    </SafeAreaView>
  );
}
