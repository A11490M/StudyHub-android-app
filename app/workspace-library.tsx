import {
  View, Text, TouchableOpacity, ScrollView, FlatList,
  ActivityIndicator, Alert, TextInput, Modal, Linking,
} from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuthContext } from "@/lib/auth-context";
import { useState, useEffect } from "react";
import {
  collection, query, where, onSnapshot,
  addDoc, deleteDoc, doc, Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import * as DocumentPicker from "expo-document-picker";

const CLOUD_NAME    = "dgn71auou";
const UPLOAD_PRESET = "studyhub_unsigned";
const CAT_COLORS: Record<string, string> = { notes: "#6366F1", books: "#10B981", papers: "#F59E0B" };
const CAT_ICONS:  Record<string, string> = { notes: "📝", books: "📗", papers: "📄" };

function pdfThumb(url: string): string | null {
  if (!url || !url.includes("cloudinary.com") || !url.toLowerCase().includes(".pdf")) return null;
  try {
    return url
      .replace("/raw/upload/",   "/image/upload/pg_1,f_jpg,w_400,h_560,c_fit/")
      .replace("/image/upload/", "/image/upload/pg_1,f_jpg,w_400,h_560,c_fit/")
      .replace("pg_1,f_jpg,w_400,h_560,c_fit/pg_1,f_jpg,w_400,h_560,c_fit/", "pg_1,f_jpg,w_400,h_560,c_fit/");
  } catch { return null; }
}

function fmtSize(b: number) {
  return b < 1048576 ? (b / 1024).toFixed(1) + " KB" : (b / 1048576).toFixed(2) + " MB";
}

export default function WorkspaceLibraryScreen() {
  const { id: workspaceId, name: workspaceName } = useLocalSearchParams<{ id: string; name: string }>();
  const { user } = useAuthContext();
  const router   = useRouter();

  const [docs,         setDocs]         = useState<any[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [search,       setSearch]       = useState("");
  const [uploadModal,  setUploadModal]  = useState(false);
  const [uploading,    setUploading]    = useState(false);

  // Upload form
  const [title,       setTitle]       = useState("");
  const [description, setDescription] = useState("");
  const [category,    setCategory]    = useState<"notes" | "books" | "papers">("notes");
  const [file,        setFile]        = useState<any>(null);

  // Real-time listener on workspaceDocuments collection
  useEffect(() => {
    if (!workspaceId) return;
    const q = query(collection(db, "workspaceDocuments"), where("workspaceId", "==", workspaceId));
    const unsub = onSnapshot(q, snap => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a: any, b: any) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      setDocs(list);
      setLoading(false);
    }, () => setLoading(false));
    return unsub;
  }, [workspaceId]);

  const pickFile = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "application/msword",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "image/*"],
        copyToCacheDirectory: true,
      });
      if (!r.canceled && r.assets?.[0]) setFile(r.assets[0]);
    } catch { Alert.alert("Error", "Could not pick file"); }
  };

  const handleUpload = async () => {
    if (!title.trim()) { Alert.alert("Error", "Enter a title"); return; }
    if (!file)         { Alert.alert("Error", "Select a file"); return; }
    if (!user)         return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", { uri: file.uri, type: file.mimeType ?? "application/pdf", name: file.name } as any);
      form.append("upload_preset", UPLOAD_PRESET);
      form.append("folder", "studyhub_workspace");
      const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/raw/upload`, { method: "POST", body: form });
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e?.error?.message ?? "Upload failed"); }
      const data = await res.json();
      await addDoc(collection(db, "workspaceDocuments"), {
        workspaceId,
        title: title.trim(),
        description: description.trim(),
        category,
        fileUrl: data.secure_url,
        fileName: file.name,
        fileSize: file.size ?? 0,
        uploadedBy: user.uid,
        uploadedByName: user.displayName || "Member",
        downloads: 0,
        createdAt: Timestamp.now(),
      });
      setTitle(""); setDescription(""); setFile(null);
      setUploadModal(false);
      Alert.alert("✅ Uploaded!", "Document added to workspace library.");
    } catch (e: any) {
      Alert.alert("Upload Failed", e.message ?? "Try again.");
    } finally { setUploading(false); }
  };

  const handleDelete = (d: any) => {
    if (d.uploadedBy !== user?.uid) { Alert.alert("Permission denied", "Only the uploader can delete this."); return; }
    Alert.alert("Delete", `Delete "${d.title}"?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        try { await deleteDoc(doc(db, "workspaceDocuments", d.id)); }
        catch { Alert.alert("Error", "Failed to delete"); }
      }},
    ]);
  };

  const filtered = docs.filter(d =>
    d.title?.toLowerCase().includes(search.toLowerCase()) ||
    d.uploadedByName?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0F172A" }}>

      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, backgroundColor: "#1E293B", borderBottomWidth: 1, borderBottomColor: "#334155", gap: 12 }}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={{ fontSize: 22, color: "#94A3B8" }}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#F8FAFC" }}>🏢 {workspaceName}</Text>
          <Text style={{ fontSize: 11, color: "#64748B" }}>Private Library · {docs.length} doc{docs.length !== 1 ? "s" : ""}</Text>
        </View>
        <TouchableOpacity
          style={{ backgroundColor: "#6366F1", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 }}
          onPress={() => setUploadModal(true)}>
          <Text style={{ color: "#FFF", fontSize: 13, fontWeight: "700" }}>+ Upload</Text>
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={{ padding: 12, backgroundColor: "#1E293B", borderBottomWidth: 1, borderBottomColor: "#334155" }}>
        <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#0F172A", borderRadius: 12, paddingHorizontal: 12, gap: 8, borderWidth: 1, borderColor: "#334155" }}>
          <Text>🔍</Text>
          <TextInput style={{ flex: 1, paddingVertical: 10, color: "#F8FAFC", fontSize: 14 }}
            placeholder="Search documents..." placeholderTextColor="#475569"
            value={search} onChangeText={setSearch} />
        </View>
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color="#6366F1" size="large" />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={d => d.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}
          ListEmptyComponent={
            <View style={{ alignItems: "center", paddingVertical: 60, gap: 12 }}>
              <Text style={{ fontSize: 48 }}>📭</Text>
              <Text style={{ fontSize: 17, fontWeight: "700", color: "#F8FAFC" }}>No documents yet</Text>
              <Text style={{ fontSize: 13, color: "#64748B", textAlign: "center" }}>Upload study materials for workspace members.</Text>
              <TouchableOpacity style={{ backgroundColor: "#6366F1", borderRadius: 14, paddingHorizontal: 24, paddingVertical: 12, marginTop: 4 }}
                onPress={() => setUploadModal(true)}>
                <Text style={{ color: "#FFF", fontWeight: "700" }}>+ Upload Document</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item: d }) => {
            const accent = CAT_COLORS[d.category] ?? "#6366F1";
            const thumb  = pdfThumb(d.fileUrl);
            return (
              <View style={{ backgroundColor: "#1E293B", borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: "#334155" }}>
                <View style={{ height: 3, backgroundColor: accent }} />
                {thumb ? (
                  <Image source={{ uri: thumb }} style={{ width: "100%", height: 110 }} contentFit="cover" />
                ) : (
                  <View style={{ height: 80, alignItems: "center", justifyContent: "center", backgroundColor: "#0F172A" }}>
                    <Text style={{ fontSize: 40 }}>{CAT_ICONS[d.category] ?? "📄"}</Text>
                  </View>
                )}
                <View style={{ padding: 14, gap: 6 }}>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: "#F8FAFC" }} numberOfLines={2}>{d.title}</Text>
                  {d.description ? <Text style={{ fontSize: 13, color: "#64748B" }} numberOfLines={1}>{d.description}</Text> : null}
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={{ fontSize: 12, color: "#475569" }}>👤 {d.uploadedByName} · {fmtSize(d.fileSize)}</Text>
                    <View style={{ flexDirection: "row", gap: 12 }}>
                      {d.uploadedBy === user?.uid && (
                        <TouchableOpacity onPress={() => handleDelete(d)}>
                          <Text style={{ fontSize: 13, color: "#EF4444" }}>🗑️</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity onPress={() => Linking.openURL(d.fileUrl)}>
                        <Text style={{ fontSize: 13, color: "#6366F1", fontWeight: "600" }}>Open ↗</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Upload Modal */}
      <Modal visible={uploadModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: "#0F172A" }}>
          <View style={{ flexDirection: "row", alignItems: "center", padding: 16, borderBottomWidth: 1, borderBottomColor: "#1E293B" }}>
            <TouchableOpacity onPress={() => setUploadModal(false)}>
              <Text style={{ color: "#6366F1", fontSize: 16, fontWeight: "600" }}>Cancel</Text>
            </TouchableOpacity>
            <Text style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: "700", color: "#FFF" }}>Upload to Workspace</Text>
            <TouchableOpacity onPress={handleUpload} disabled={uploading}>
              {uploading
                ? <ActivityIndicator color="#6366F1" />
                : <Text style={{ color: "#6366F1", fontSize: 16, fontWeight: "700" }}>Upload</Text>
              }
            </TouchableOpacity>
          </View>
          <ScrollView style={{ padding: 16 }} contentContainerStyle={{ gap: 16 }}>
            {/* File picker */}
            <TouchableOpacity
              style={{ borderRadius: 16, padding: 20, alignItems: "center", borderWidth: 2, borderStyle: "dashed", borderColor: file ? "#6366F1" : "#334155", backgroundColor: file ? "#1E293B" : "#0F172A" }}
              onPress={pickFile}>
              <Text style={{ fontSize: 36, marginBottom: 8 }}>{file ? "✅" : "📂"}</Text>
              {file
                ? <Text style={{ color: "#FFF", fontWeight: "600", textAlign: "center" }} numberOfLines={2}>{file.name}</Text>
                : <Text style={{ color: "#64748B" }}>Tap to select file</Text>
              }
            </TouchableOpacity>
            <View style={{ gap: 6 }}>
              <Text style={{ color: "#94A3B8", fontSize: 13, fontWeight: "600" }}>Title *</Text>
              <TextInput style={{ backgroundColor: "#1E293B", borderRadius: 12, padding: 14, color: "#FFF", fontSize: 16, borderWidth: 1, borderColor: "#334155" }}
                placeholder="Document title" placeholderTextColor="#475569"
                value={title} onChangeText={setTitle} />
            </View>
            <View style={{ gap: 6 }}>
              <Text style={{ color: "#94A3B8", fontSize: 13, fontWeight: "600" }}>Description</Text>
              <TextInput style={{ backgroundColor: "#1E293B", borderRadius: 12, padding: 14, color: "#FFF", fontSize: 16, borderWidth: 1, borderColor: "#334155", minHeight: 80, textAlignVertical: "top" }}
                placeholder="Brief description..." placeholderTextColor="#475569"
                value={description} onChangeText={setDescription} multiline />
            </View>
            <View style={{ gap: 8 }}>
              <Text style={{ color: "#94A3B8", fontSize: 13, fontWeight: "600" }}>Category</Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {(["notes", "books", "papers"] as const).map(c => (
                  <TouchableOpacity key={c}
                    style={{ flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: "center", backgroundColor: category === c ? "#6366F1" : "#1E293B", borderWidth: 1, borderColor: category === c ? "#6366F1" : "#334155" }}
                    onPress={() => setCategory(c)}>
                    <Text style={{ color: category === c ? "#FFF" : "#64748B", fontWeight: "600", textTransform: "capitalize", fontSize: 13 }}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
