import { View, Text, FlatList, Pressable, ActivityIndicator, Alert, Linking } from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useRouter, useFocusEffect } from "expo-router";
import { useState, useCallback } from "react";
import {
  getDownloadedFiles, deleteDownloadedFile, openFile, shareFile,
  formatFileSize, type DownloadedFile,
} from "@/lib/download-service";

export default function DownloadsScreen() {
  const router = useRouter();
  const [files, setFiles] = useState<DownloadedFile[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getDownloadedFiles();
      setFiles(result);
    } catch (_) {}
    finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const handleDelete = (file: DownloadedFile) => {
    Alert.alert("Delete File", `Delete "${file.fileName}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete", style: "destructive", onPress: async () => {
          try {
            await deleteDownloadedFile(file.id);
            setFiles((prev) => prev.filter((f) => f.id !== file.id));
          } catch (_) { Alert.alert("Error", "Failed to delete file."); }
        }
      }
    ]);
  };

  const handleOpen = async (file: DownloadedFile) => {
    try {
      // Try local file first, fall back to URL
      await openFile(file.localPath);
    } catch (_) {
      if (file.fileUrl) await Linking.openURL(file.fileUrl);
    }
  };

  return (
    <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
      <View style={{ flex: 1, padding: 20, gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable
            style={({ pressed }) => ({ backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 })}
            onPress={() => router.back()}
          >
            <Text style={{ color: "#94a3b8", fontWeight: "700" }}>← Back</Text>
          </Pressable>
          <View>
            <Text style={{ fontSize: 22, fontWeight: "800", color: "#f1f5f9" }}>My Downloads</Text>
            <Text style={{ fontSize: 13, color: "#64748b" }}>{files.length} file{files.length !== 1 ? "s" : ""}</Text>
          </View>
        </View>

        {loading ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator size="large" color="#6366f1" />
          </View>
        ) : (
          <FlatList
            data={files}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <View style={{ backgroundColor: "#1e293b", borderRadius: 16, padding: 16, marginBottom: 12, gap: 14, borderWidth: 1, borderColor: "#334155" }}>
                <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                  <View style={{ width: 46, height: 46, borderRadius: 12, backgroundColor: "#6366f122", alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontSize: 24 }}>📄</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: "#f1f5f9" }} numberOfLines={2}>{item.fileName}</Text>
                    <Text style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
                      {formatFileSize(item.fileSize)} • {item.downloadedAt.toLocaleDateString()}
                    </Text>
                  </View>
                </View>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Pressable
                    style={({ pressed }) => ({ flex: 1, backgroundColor: pressed ? "#4f46e5" : "#6366f122", borderRadius: 10, paddingVertical: 10, alignItems: "center", borderWidth: 1, borderColor: "#6366f144" })}
                    onPress={() => handleOpen(item)}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "600", color: "#6366f1" }}>📂 Open</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => ({ flex: 1, backgroundColor: pressed ? "#059669" : "#10b98122", borderRadius: 10, paddingVertical: 10, alignItems: "center", borderWidth: 1, borderColor: "#10b98144" })}
                    onPress={() => shareFile(item.localPath, item.fileName)}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "600", color: "#10b981" }}>↗️ Share</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => ({ flex: 1, backgroundColor: pressed ? "#450a0a" : "#ef444422", borderRadius: 10, paddingVertical: 10, alignItems: "center", borderWidth: 1, borderColor: "#ef444444" })}
                    onPress={() => handleDelete(item)}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "600", color: "#ef4444" }}>🗑 Delete</Text>
                  </Pressable>
                </View>
              </View>
            )}
            ListEmptyComponent={
              <View style={{ flex: 1, alignItems: "center", paddingVertical: 64, gap: 12 }}>
                <Text style={{ fontSize: 52 }}>📥</Text>
                <Text style={{ fontSize: 18, fontWeight: "700", color: "#f1f5f9" }}>No Downloads Yet</Text>
                <Text style={{ fontSize: 14, color: "#64748b", textAlign: "center" }}>
                  Download documents from the library to access them offline
                </Text>
                <Pressable
                  style={({ pressed }) => ({ backgroundColor: pressed ? "#4f46e5" : "#6366f1", borderRadius: 12, paddingHorizontal: 24, paddingVertical: 12, marginTop: 8 })}
                  onPress={() => router.push("/(tabs)/library")}
                >
                  <Text style={{ fontSize: 15, fontWeight: "700", color: "#fff" }}>Browse Library</Text>
                </Pressable>
              </View>
            }
          />
        )}
      </View>
    </ScreenContainer>
  );
}
