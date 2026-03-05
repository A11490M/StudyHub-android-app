import {
  View, Text, TextInput, Pressable, ScrollView,
  Alert, ActivityIndicator, Modal
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useState } from "react";
import { useAuthContext } from "@/lib/auth-context";
import { createDocument, formatFileSize, hashPassword, awardCoins } from "@/lib/firestore-service";
import { uploadToCloudinary } from "@/lib/cloudinary";
import { useRouter } from "expo-router";

const SUBJECTS = ["Physics", "Chemistry", "Mathematics", "Biology", "Computer Science", "English", "History", "Geography", "Economics", "Other"];

let DocumentPicker: any = null;
try { DocumentPicker = require("expo-document-picker"); } catch (_) {}

const DEMO_FILES = [
  { name: "physics_notes_ch1.pdf", size: 2048000, type: "application/pdf" },
  { name: "organic_chemistry.pdf", size: 5120000, type: "application/pdf" },
  { name: "calculus_problems.pdf", size: 3072000, type: "application/pdf" },
  { name: "biology_diagrams.pdf", size: 4096000, type: "application/pdf" },
  { name: "history_notes.docx", size: 1024000, type: "application/msword" },
];

export default function UploadScreen() {
  const { user } = useAuthContext();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<"notes" | "books" | "papers">("notes");
  const [subject, setSubject] = useState("Mathematics");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [isPasswordProtected, setIsPasswordProtected] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [selectedFile, setSelectedFile] = useState<{ name: string; size: number; uri?: string; type: string } | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showFilePicker, setShowFilePicker] = useState(false);

  // Block guests from uploading
  if (user?.isAnonymous) {
    return (
      <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 20 }}>
          <Text style={{ fontSize: 64 }}>🔒</Text>
          <Text style={{ fontSize: 22, fontWeight: "800", color: "#f1f5f9", textAlign: "center" }}>Sign In to Upload</Text>
          <Text style={{ fontSize: 15, color: "#64748b", textAlign: "center", lineHeight: 24 }}>
            Only registered users can upload documents. Sign in with Google to share your study materials with the community.
          </Text>
          <Pressable
            style={({ pressed }) => ({ backgroundColor: pressed ? "#4f46e5" : "#6366f1", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 32 })}
            onPress={() => router.replace("/login")}
          >
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#fff" }}>Sign In with Google</Text>
          </Pressable>
          <Text style={{ fontSize: 12, color: "#334155", marginTop: 8 }}>Made with ❤️ by Aniket</Text>
        </View>
      </ScreenContainer>
    );
  }

  const handlePickFile = async () => {
    if (DocumentPicker) {
      try {
        const result = await DocumentPicker.getDocumentAsync({
          type: ["application/pdf", "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "image/*", "text/*"],
          copyToCacheDirectory: true,
        });
        if (!result.canceled && result.assets?.length > 0) {
          const file = result.assets[0];
          setSelectedFile({ name: file.name, size: file.size || 0, uri: file.uri, type: file.mimeType || "application/pdf" });
          if (!title.trim()) setTitle(file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " "));
          return;
        }
      } catch (_) {}
    }
    setShowFilePicker(true);
  };

  const handleUpload = async () => {
    if (!title.trim()) { Alert.alert("Missing Info", "Please enter a title."); return; }
    if (!selectedFile) { Alert.alert("No File", "Please select a file first."); return; }
    if (!user) return;
    if (isPasswordProtected && password.trim().length < 4) {
      Alert.alert("Weak Password", "Password must be at least 4 characters."); return;
    }

    setIsUploading(true);
    setUploadProgress("Preparing upload...");
    try {
      let fileUrl = "";
      if (selectedFile.uri) {
        setUploadProgress("Uploading to Cloudinary...");
        const result = await uploadToCloudinary(selectedFile.uri, selectedFile.name, selectedFile.type);
        fileUrl = result.url;
      } else {
        fileUrl = `https://res.cloudinary.com/dgn71auou/raw/upload/studyhub_documents/${selectedFile.name}`;
      }

      setUploadProgress("Securing & saving...");
      // Hash password before storing — never store plain text
      const passwordHash = isPasswordProtected ? await hashPassword(password.trim()) : undefined;

      await createDocument({
        title: title.trim(),
        description: description.trim(),
        category,
        subject,
        uploadedBy: user.uid,
        uploadedByName: user.displayName || "Student",
        fileUrl,
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
        visibility,
        isPasswordProtected,
        passwordHash,
        rating: 0,
        ratingCount: 0,
        downloads: 0,
      });

      // Award 3 coins for uploading
      await awardCoins(user.uid, 3, "upload");
      setShowSuccess(true);
      setTitle(""); setDescription(""); setSelectedFile(null);
      setPassword(""); setIsPasswordProtected(false);
    } catch (err: any) {
      Alert.alert("Upload Failed", err?.message || "Please try again.");
    } finally {
      setIsUploading(false);
      setUploadProgress("");
    }
  };

  return (
    <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={{ padding: 20, gap: 22, paddingBottom: 40 }}>
          <View>
            <Text style={{ fontSize: 26, fontWeight: "800", color: "#f1f5f9" }}>Upload Content</Text>
            <Text style={{ fontSize: 14, color: "#64748b", marginTop: 2 }}>Share your study materials with the community</Text>
          </View>

          {/* File Picker */}
          <Pressable
            style={({ pressed }) => ({
              backgroundColor: "#1e293b", borderRadius: 16,
              borderWidth: 2, borderColor: selectedFile ? "#6366f1" : "#334155",
              borderStyle: selectedFile ? "solid" : "dashed",
              padding: 28, alignItems: "center", gap: 10, opacity: pressed ? 0.8 : 1,
            })}
            onPress={handlePickFile}
            disabled={isUploading}
          >
            {selectedFile ? (
              <>
                <Text style={{ fontSize: 44 }}>{selectedFile.name.endsWith(".pdf") ? "📄" : "📝"}</Text>
                <Text style={{ fontSize: 15, fontWeight: "700", color: "#f1f5f9", textAlign: "center" }}>{selectedFile.name}</Text>
                <Text style={{ fontSize: 13, color: "#6366f1" }}>{formatFileSize(selectedFile.size)} • Tap to change</Text>
              </>
            ) : (
              <>
                <Text style={{ fontSize: 44 }}>📂</Text>
                <Text style={{ fontSize: 16, fontWeight: "700", color: "#f1f5f9" }}>Select File</Text>
                <Text style={{ fontSize: 13, color: "#64748b" }}>PDF, Word, images and more</Text>
              </>
            )}
          </Pressable>

          {/* Title */}
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: "#94a3b8" }}>Title *</Text>
            <TextInput
              style={{ backgroundColor: "#1e293b", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, color: "#f1f5f9", fontSize: 15, borderWidth: 1, borderColor: "#334155" }}
              placeholder="Enter a descriptive title"
              placeholderTextColor="#475569"
              value={title}
              onChangeText={setTitle}
              editable={!isUploading}
            />
          </View>

          {/* Description */}
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: "#94a3b8" }}>Description</Text>
            <TextInput
              style={{ backgroundColor: "#1e293b", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, color: "#f1f5f9", fontSize: 15, height: 90, borderWidth: 1, borderColor: "#334155" }}
              placeholder="Topics covered, chapter, exam year..."
              placeholderTextColor="#475569"
              value={description}
              onChangeText={setDescription}
              multiline
              textAlignVertical="top"
              editable={!isUploading}
            />
          </View>

          {/* Category */}
          <View style={{ gap: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: "#94a3b8" }}>Category</Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {([{ key: "notes", label: "📝 Notes" }, { key: "books", label: "📗 Books" }, { key: "papers", label: "📄 Papers" }] as const).map((cat) => (
                <Pressable
                  key={cat.key}
                  style={{ flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: "center", backgroundColor: category === cat.key ? "#6366f1" : "#1e293b", borderWidth: 1, borderColor: category === cat.key ? "#6366f1" : "#334155" }}
                  onPress={() => setCategory(cat.key)}
                  disabled={isUploading}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: category === cat.key ? "#fff" : "#64748b" }}>{cat.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Subject */}
          <View style={{ gap: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: "#94a3b8" }}>Subject</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {SUBJECTS.map((s) => (
                  <Pressable
                    key={s}
                    style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: subject === s ? "#6366f1" : "#1e293b", borderWidth: 1, borderColor: subject === s ? "#6366f1" : "#334155" }}
                    onPress={() => setSubject(s)}
                    disabled={isUploading}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "600", color: subject === s ? "#fff" : "#64748b" }}>{s}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </View>

          {/* Visibility */}
          <View style={{ gap: 10 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: "#94a3b8" }}>Visibility</Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {([
                { key: "public", label: "🌐 Public", desc: "Anyone can find it" },
                { key: "private", label: "🔒 Private", desc: "Only visible to you" }
              ] as const).map((vis) => (
                <Pressable
                  key={vis.key}
                  style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 12, backgroundColor: visibility === vis.key ? "#6366f122" : "#1e293b", borderWidth: 1.5, borderColor: visibility === vis.key ? "#6366f1" : "#334155", gap: 2 }}
                  onPress={() => setVisibility(vis.key)}
                  disabled={isUploading}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: visibility === vis.key ? "#6366f1" : "#64748b", textAlign: "center" }}>{vis.label}</Text>
                  <Text style={{ fontSize: 11, color: "#475569", textAlign: "center" }}>{vis.desc}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Password Protection */}
          <View style={{ backgroundColor: "#1e293b", borderRadius: 16, padding: 16, gap: 14, borderWidth: 1, borderColor: isPasswordProtected ? "#f59e0b55" : "#334155" }}>
            <Pressable
              style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
              onPress={() => { setIsPasswordProtected(!isPasswordProtected); setPassword(""); }}
              disabled={isUploading}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Text style={{ fontSize: 22 }}>🔐</Text>
                <View>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: "#f1f5f9" }}>Password Protection</Text>
                  <Text style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>Require password to download</Text>
                </View>
              </View>
              <View style={{ width: 48, height: 28, borderRadius: 14, backgroundColor: isPasswordProtected ? "#f59e0b" : "#334155", justifyContent: "center", paddingHorizontal: 3 }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: "#fff", alignSelf: isPasswordProtected ? "flex-end" : "flex-start" }} />
              </View>
            </Pressable>
            {isPasswordProtected && (
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 13, color: "#94a3b8", fontWeight: "600" }}>Set Download Password</Text>
                <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#0f172a", borderRadius: 12, borderWidth: 1, borderColor: "#f59e0b55", paddingHorizontal: 14 }}>
                  <TextInput
                    style={{ flex: 1, color: "#f1f5f9", paddingVertical: 12, fontSize: 15 }}
                    placeholder="Enter password (min 4 chars)"
                    placeholderTextColor="#475569"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    editable={!isUploading}
                  />
                  <Pressable onPress={() => setShowPassword(!showPassword)}>
                    <Text style={{ fontSize: 18 }}>{showPassword ? "🙈" : "👁️"}</Text>
                  </Pressable>
                </View>
                <Text style={{ fontSize: 12, color: "#f59e0b" }}>🔒 Password is encrypted before storing</Text>
              </View>
            )}
          </View>

          {/* Upload Button */}
          <Pressable
            style={({ pressed }) => ({ backgroundColor: isUploading ? "#334155" : pressed ? "#4f46e5" : "#6366f1", borderRadius: 14, paddingVertical: 16, alignItems: "center" })}
            onPress={handleUpload}
            disabled={isUploading}
          >
            {isUploading ? (
              <View style={{ alignItems: "center", gap: 8 }}>
                <ActivityIndicator color="#fff" size="small" />
                <Text style={{ fontSize: 13, color: "#c7d2fe" }}>{uploadProgress}</Text>
              </View>
            ) : (
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#fff" }}>⬆️  Upload Document</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>

      {/* File Picker Modal */}
      <Modal visible={showFilePicker} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: "#00000099", justifyContent: "flex-end" }}>
          <View style={{ backgroundColor: "#1e293b", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 }}>
            <Text style={{ fontSize: 18, fontWeight: "800", color: "#f1f5f9", marginBottom: 4 }}>Select Demo File</Text>
            <Text style={{ fontSize: 13, color: "#64748b", marginBottom: 20 }}>For testing purposes</Text>
            {DEMO_FILES.map((file) => (
              <Pressable
                key={file.name}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#334155", backgroundColor: pressed ? "#263548" : "transparent" })}
                onPress={() => {
                  setSelectedFile(file);
                  if (!title.trim()) setTitle(file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " "));
                  setShowFilePicker(false);
                }}
              >
                <Text style={{ fontSize: 24 }}>{file.name.endsWith(".pdf") ? "📄" : "📝"}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, color: "#f1f5f9", fontWeight: "600" }}>{file.name}</Text>
                  <Text style={{ fontSize: 12, color: "#64748b" }}>{formatFileSize(file.size)}</Text>
                </View>
              </Pressable>
            ))}
            <Pressable style={{ marginTop: 16, paddingVertical: 14, alignItems: "center" }} onPress={() => setShowFilePicker(false)}>
              <Text style={{ color: "#64748b", fontSize: 16, fontWeight: "600" }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Success Modal */}
      <Modal visible={showSuccess} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: "#00000099", alignItems: "center", justifyContent: "center", padding: 32 }}>
          <View style={{ backgroundColor: "#1e293b", borderRadius: 24, padding: 32, alignItems: "center", gap: 16, width: "100%" }}>
            <Text style={{ fontSize: 60 }}>🎉</Text>
            <Text style={{ fontSize: 22, fontWeight: "800", color: "#f1f5f9" }}>Uploaded!</Text>
            <Text style={{ fontSize: 15, color: "#64748b", textAlign: "center" }}>
              {isPasswordProtected ? "Your file is password-protected and live!" : "Your document is now live! You earned 3 🪙 coins!"}
            </Text>
            <Pressable
              style={({ pressed }) => ({ backgroundColor: pressed ? "#4f46e5" : "#6366f1", borderRadius: 14, paddingVertical: 14, alignSelf: "stretch", alignItems: "center" })}
              onPress={() => setShowSuccess(false)}
            >
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#fff" }}>Done ✓</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}
