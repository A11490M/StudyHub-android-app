import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, Alert, ActivityIndicator
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useState } from "react";
import { useAuthContext } from "@/lib/auth-context";
import { uploadDocument } from "@/lib/firestore-service";
import * as DocumentPicker from "expo-document-picker";

export default function UploadScreen() {
  const { user } = useAuthContext();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<"notes" | "books" | "papers">("notes");
  const [subject, setSubject] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [password, setPassword] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<{
    name: string; size: number; uri: string; mimeType?: string;
  } | null>(null);

  const isGuest = !user || user.isAnonymous;

  const handlePickFile = async () => {
    if (isGuest) {
      Alert.alert(
        "Login Required",
        "You need to log in with Google to upload documents. Guest accounts are view-only.",
        [{ text: "OK" }]
      );
      return;
    }
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          "application/pdf",
          "application/msword",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "image/*",
        ],
        copyToCacheDirectory: true,
      });
      if (!result.canceled && result.assets?.[0]) {
        const a = result.assets[0];
        setSelectedFile({ name: a.name, size: a.size ?? 0, uri: a.uri, mimeType: a.mimeType });
      }
    } catch {
      Alert.alert("Error", "Failed to pick file. Please try again.");
    }
  };

  const handleUpload = async () => {
    if (isGuest) {
      Alert.alert("Login Required", "Please log in with Google to upload documents.");
      return;
    }
    if (!title.trim()) { Alert.alert("Error", "Please enter a title"); return; }
    if (!selectedFile) { Alert.alert("Error", "Please select a file"); return; }
    if (!user) { Alert.alert("Error", "You must be logged in to upload"); return; }
    if (visibility === "private" && !password.trim()) {
      Alert.alert("Error", "Please set a password for your private document");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", {
        uri: selectedFile.uri,
        type: selectedFile.mimeType ?? "application/pdf",
        name: selectedFile.name,
      } as any);
      formData.append("upload_preset", "studyhub_unsigned");
      formData.append("cloud_name", "dgn71auou");

      const res = await fetch("https://api.cloudinary.com/v1_1/dgn71auou/raw/upload", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) throw new Error("Cloudinary upload failed");
      const data = await res.json();

      await uploadDocument({
        title: title.trim(),
        description: description.trim(),
        category,
        subject: subject.trim(),
        uploadedBy: user.uid,
        uploadedByName: user.displayName || "Anonymous",
        fileUrl: data.secure_url,
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
        visibility,
        ...(visibility === "private" && password.trim() ? { password: password.trim() } : {}),
        rating: 0,
        downloads: 0,
      } as any);

      Alert.alert("✅ Uploaded!", "Your document is now live in the library.");
      setTitle(""); setDescription(""); setSubject(""); setSelectedFile(null);
      setVisibility("public"); setPassword("");
    } catch (e) {
      console.error(e);
      Alert.alert("Upload Failed", "Please check your connection and try again.");
    } finally {
      setIsUploading(false);
    }
  };

  const fmt = (b: number) =>
    b < 1048576 ? (b / 1024).toFixed(1) + " KB" : (b / 1048576).toFixed(2) + " MB";

  return (
    <ScreenContainer>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View className="mb-6 mt-2">
          <Text className="text-2xl font-bold text-foreground">Upload Content</Text>
          <Text className="text-sm text-muted mt-1">Share your study materials with the community</Text>
        </View>

        {/* Guest warning */}
        {isGuest && (
          <View className="bg-warning/10 border border-warning/30 rounded-xl px-4 py-3 mb-4 flex-row items-center gap-2">
            <Text className="text-base">👤</Text>
            <Text className="text-xs text-warning flex-1">Log in with Google to upload documents</Text>
          </View>
        )}

        {/* File picker */}
        <TouchableOpacity
          className={`rounded-2xl p-6 items-center justify-center mb-6 border-2 border-dashed ${
            selectedFile ? "border-primary bg-primary/5" : "border-border bg-surface"
          }`}
          onPress={handlePickFile}
          disabled={isUploading}
          activeOpacity={0.7}
        >
          <Text className="text-4xl mb-3">{selectedFile ? "✅" : "📂"}</Text>
          {selectedFile ? (
            <>
              <Text className="text-base font-bold text-foreground text-center" numberOfLines={2}>{selectedFile.name}</Text>
              <Text className="text-sm text-muted mt-1">{fmt(selectedFile.size)}</Text>
              <Text className="text-xs text-primary mt-2 font-semibold">Tap to change file</Text>
            </>
          ) : (
            <>
              <Text className="text-base font-bold text-foreground">Tap to Select File</Text>
              <Text className="text-sm text-muted mt-1">PDF, DOC, DOCX or images</Text>
            </>
          )}
        </TouchableOpacity>

        <View className="gap-2 mb-4">
          <Text className="text-sm font-bold text-foreground">Title *</Text>
          <TextInput
            className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
            placeholder="Enter document title"
            placeholderTextColor="#9BA1A6"
            value={title} onChangeText={setTitle} editable={!isUploading}
          />
        </View>

        <View className="gap-2 mb-4">
          <Text className="text-sm font-bold text-foreground">Description</Text>
          <TextInput
            className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
            placeholder="Brief description..."
            placeholderTextColor="#9BA1A6"
            value={description} onChangeText={setDescription}
            multiline style={{ minHeight: 80, textAlignVertical: "top" }}
            editable={!isUploading}
          />
        </View>

        <View className="gap-2 mb-4">
          <Text className="text-sm font-bold text-foreground">Subject</Text>
          <TextInput
            className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
            placeholder="e.g. Physics, Chemistry"
            placeholderTextColor="#9BA1A6"
            value={subject} onChangeText={setSubject} editable={!isUploading}
          />
        </View>

        <View className="gap-2 mb-4">
          <Text className="text-sm font-bold text-foreground">Category *</Text>
          <View className="flex-row gap-2">
            {([
              { k: "notes",  i: "📝", l: "Notes"  },
              { k: "books",  i: "📗", l: "Books"  },
              { k: "papers", i: "📄", l: "Papers" },
            ] as const).map((c) => (
              <TouchableOpacity
                key={c.k}
                className={`flex-1 py-3 rounded-xl border items-center ${
                  category === c.k ? "bg-primary border-primary" : "bg-surface border-border"
                }`}
                onPress={() => setCategory(c.k)}
                disabled={isUploading}
                activeOpacity={0.8}
              >
                <Text className="text-lg">{c.i}</Text>
                <Text className={`text-xs font-bold mt-1 ${category === c.k ? "text-background" : "text-muted"}`}>{c.l}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Visibility with password */}
        <View className="gap-2 mb-4">
          <Text className="text-sm font-bold text-foreground">Visibility</Text>
          <View className="flex-row gap-2">
            {([
              { k: "public",  i: "🌐", l: "Public"  },
              { k: "private", i: "🔒", l: "Private" },
            ] as const).map((v) => (
              <TouchableOpacity
                key={v.k}
                className={`flex-1 py-3 rounded-xl border items-center flex-row justify-center gap-2 ${
                  visibility === v.k ? "bg-primary border-primary" : "bg-surface border-border"
                }`}
                onPress={() => setVisibility(v.k)}
                disabled={isUploading}
                activeOpacity={0.8}
              >
                <Text>{v.i}</Text>
                <Text className={`text-sm font-bold ${visibility === v.k ? "text-background" : "text-foreground"}`}>{v.l}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Password field — only shown when Private is selected */}
        {visibility === "private" && (
          <View className="gap-2 mb-4">
            <Text className="text-sm font-bold text-foreground">Document Password *</Text>
            <TextInput
              className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
              placeholder="Set a password to protect this document"
              placeholderTextColor="#9BA1A6"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              editable={!isUploading}
            />
            <Text className="text-xs text-muted">
              🔒 Only people with this password can download your document
            </Text>
          </View>
        )}

        <TouchableOpacity
          className={`py-4 rounded-2xl items-center mb-4 ${isUploading || isGuest ? "bg-muted" : "bg-primary"}`}
          onPress={handleUpload}
          disabled={isUploading}
          activeOpacity={0.85}
        >
          {isUploading ? (
            <View className="flex-row items-center gap-3">
              <ActivityIndicator color="#fff" size="small" />
              <Text className="text-base font-bold text-background">Uploading...</Text>
            </View>
          ) : (
            <Text className="text-base font-bold text-background">⬆️  Upload Document</Text>
          )}
        </TouchableOpacity>

        <View className="bg-warning/10 border border-warning/20 rounded-xl p-4">
          <Text className="text-sm text-foreground">
            <Text className="font-bold">🪙 Earn coins! </Text>
            You get +3 coins for every document you upload.
          </Text>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}
