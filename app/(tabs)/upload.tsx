import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, Alert, ActivityIndicator,
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useState } from "react";
import { useAuthContext } from "@/lib/auth-context";
import { uploadDocument, getUserProfile, updateUserCoins, addCoinTransaction } from "@/lib/firestore-service";
import * as DocumentPicker from "expo-document-picker";
import { useRouter } from "expo-router";

const CLOUD_NAME    = "dgn71auou";
const UPLOAD_PRESET = "studyhub_unsigned";
const COIN_REWARD   = 3;

export default function UploadScreen() {
  const { user } = useAuthContext();
  const router   = useRouter();

  const [title,       setTitle]       = useState("");
  const [description, setDescription] = useState("");
  const [category,    setCategory]    = useState<"notes"|"books"|"papers">("notes");
  const [subject,     setSubject]     = useState("");
  const [visibility,  setVisibility]  = useState<"public"|"private">("public");
  const [password,    setPassword]    = useState("");
  const [showPwd,     setShowPwd]     = useState(false);
  const [uploading,   setUploading]   = useState(false);
  const [file,        setFile]        = useState<{ name:string; size:number; uri:string; mimeType?:string }|null>(null);

  const pickFile = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf","application/msword",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document","image/*"],
        copyToCacheDirectory: true,
      });
      if (!r.canceled && r.assets?.[0]) {
        const a = r.assets[0];
        setFile({ name:a.name, size:a.size??0, uri:a.uri, mimeType:a.mimeType });
      }
    } catch { Alert.alert("Error","Failed to pick file"); }
  };

  const handleUpload = async () => {
    if (!title.trim())  { Alert.alert("Error","Please enter a title"); return; }
    if (!file)          { Alert.alert("Error","Please select a file"); return; }
    if (!user)          { Alert.alert("Error","You must be logged in"); return; }
    if (visibility === "private" && password.trim().length < 4) {
      Alert.alert("Error","Private password must be at least 4 characters"); return;
    }

    setUploading(true);
    try {
      // 1. Upload to Cloudinary
      const form = new FormData();
      form.append("file", { uri:file.uri, type:file.mimeType??"application/pdf", name:file.name } as any);
      form.append("upload_preset", UPLOAD_PRESET);
      form.append("folder", "studyhub_documents");

      const res  = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/raw/upload`, { method:"POST", body:form });
      if (!res.ok) { const e = await res.json().catch(()=>({})); throw new Error(e?.error?.message??"Upload failed"); }
      const data = await res.json();

      // 2. Save to Firestore
      await uploadDocument({
        title:          title.trim(),
        description:    description.trim(),
        category,
        subject:        subject.trim(),
        uploadedBy:     user.uid,
        uploadedByName: user.displayName || "Anonymous",
        fileUrl:        data.secure_url,
        fileName:       file.name,
        fileSize:       file.size,
        visibility,
        password:       visibility === "private" ? password.trim() : "",
        rating:         0,
        downloads:      0,
      });

      // 3. Award coins (non-blocking)
      getUserProfile(user.uid).then(p => {
        const coins = ((p as any)?.coins ?? 0) + COIN_REWARD;
        updateUserCoins(user.uid, coins);
        addCoinTransaction(user.uid, { type:"earn", amount:COIN_REWARD, reason:"Document upload reward" });
      }).catch(()=>{});

      // 4. Reset form
      setTitle(""); setDescription(""); setSubject(""); setFile(null);
      setVisibility("public"); setPassword("");

      Alert.alert(
        "✅ Uploaded!",
        `Document is live in the library.\n+${COIN_REWARD} coins earned 🪙`,
        [
          { text:"View Library", onPress:() => router.push("/(tabs)/library") },
          { text:"Upload Another", style:"cancel" },
        ]
      );
    } catch(e:any) {
      Alert.alert("Upload Failed", e?.message ?? "Check your connection and try again.");
    } finally { setUploading(false); }
  };

  const fmtSize = (b:number) => b < 1048576 ? (b/1024).toFixed(1)+" KB" : (b/1048576).toFixed(2)+" MB";

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={{ padding:16, paddingBottom:40 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        <View className="mb-6 mt-2">
          <Text className="text-2xl font-bold text-foreground">Upload Content</Text>
          <Text className="text-sm text-muted mt-1">Share your study materials with the community</Text>
        </View>

        {/* File picker */}
        <TouchableOpacity
          className={`rounded-2xl p-6 items-center justify-center mb-6 border-2 border-dashed ${file ? "border-primary bg-primary/5" : "border-border bg-surface"}`}
          onPress={pickFile} disabled={uploading} activeOpacity={0.7}>
          <Text className="text-4xl mb-3">{file ? "✅" : "📂"}</Text>
          {file ? (
            <>
              <Text className="text-base font-bold text-foreground text-center" numberOfLines={2}>{file.name}</Text>
              <Text className="text-sm text-muted mt-1">{fmtSize(file.size)}</Text>
              <Text className="text-xs text-primary mt-2 font-semibold">Tap to change</Text>
            </>
          ) : (
            <>
              <Text className="text-base font-bold text-foreground">Tap to Select File</Text>
              <Text className="text-sm text-muted mt-1">PDF, DOC, DOCX or images</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Title */}
        <View className="gap-2 mb-4">
          <Text className="text-sm font-bold text-foreground">Title *</Text>
          <TextInput className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
            placeholder="Enter document title" placeholderTextColor="#9BA1A6" value={title} onChangeText={setTitle} editable={!uploading} />
        </View>

        {/* Description */}
        <View className="gap-2 mb-4">
          <Text className="text-sm font-bold text-foreground">Description</Text>
          <TextInput className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
            placeholder="Brief description..." placeholderTextColor="#9BA1A6" value={description} onChangeText={setDescription}
            multiline style={{ minHeight:80, textAlignVertical:"top" }} editable={!uploading} />
        </View>

        {/* Subject */}
        <View className="gap-2 mb-4">
          <Text className="text-sm font-bold text-foreground">Subject</Text>
          <TextInput className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
            placeholder="e.g. Physics, Chemistry" placeholderTextColor="#9BA1A6" value={subject} onChangeText={setSubject} editable={!uploading} />
        </View>

        {/* Category */}
        <View className="gap-2 mb-4">
          <Text className="text-sm font-bold text-foreground">Category *</Text>
          <View className="flex-row gap-2">
            {([{k:"notes",i:"📝",l:"Notes"},{k:"books",i:"📗",l:"Books"},{k:"papers",i:"📄",l:"Papers"}] as const).map(c => (
              <TouchableOpacity key={c.k}
                className={`flex-1 py-3 rounded-xl border items-center ${category===c.k ? "bg-primary border-primary" : "bg-surface border-border"}`}
                onPress={() => setCategory(c.k)} disabled={uploading} activeOpacity={0.8}>
                <Text className="text-lg">{c.i}</Text>
                <Text className={`text-xs font-bold mt-1 ${category===c.k ? "text-background" : "text-muted"}`}>{c.l}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Visibility — two cards side by side */}
        <View className="gap-2 mb-2">
          <Text className="text-sm font-bold text-foreground">Visibility</Text>
          <View className="flex-row gap-2">
            <TouchableOpacity
              onPress={() => { setVisibility("public"); setPassword(""); }}
              disabled={uploading}
              style={{
                flex:1, paddingVertical:14, borderRadius:12, alignItems:"center",
                borderWidth:2,
                borderColor: visibility==="public" ? "#6366F1" : "#334155",
                backgroundColor: visibility==="public" ? "#3730A3" : "#1E293B",
              }}>
              <Text style={{ fontSize:22 }}>🌐</Text>
              <Text style={{ fontWeight:"700", marginTop:4, color: visibility==="public" ? "#FFF" : "#64748B" }}>Public</Text>
              <Text style={{ fontSize:11, color: visibility==="public" ? "#A5B4FC" : "#475569", marginTop:2 }}>Anyone can download</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setVisibility("private")}
              disabled={uploading}
              style={{
                flex:1, paddingVertical:14, borderRadius:12, alignItems:"center",
                borderWidth:2,
                borderColor: visibility==="private" ? "#F59E0B" : "#334155",
                backgroundColor: visibility==="private" ? "#78350F" : "#1E293B",
              }}>
              <Text style={{ fontSize:22 }}>🔒</Text>
              <Text style={{ fontWeight:"700", marginTop:4, color: visibility==="private" ? "#FFF" : "#64748B" }}>Private</Text>
              <Text style={{ fontSize:11, color: visibility==="private" ? "#FDE68A" : "#475569", marginTop:2 }}>Password protected</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Password field — only appears when Private is selected */}
        {visibility === "private" && (
          <View style={{ marginTop:12, marginBottom:4, backgroundColor:"#1E293B", borderRadius:16, padding:16, gap:10, borderWidth:1, borderColor:"#F59E0B44" }}>
            <View>
              <Text style={{ fontSize:14, fontWeight:"700", color:"#FDE68A" }}>🔒 Set Access Password</Text>
              <Text style={{ fontSize:12, color:"#92400E", marginTop:4 }}>
                Users must enter this password to download the document.
              </Text>
            </View>
            <View style={{ flexDirection:"row", alignItems:"center", backgroundColor:"#0F172A", borderRadius:12, paddingHorizontal:14, borderWidth:1, borderColor: password.length>0 && password.length<4 ? "#EF4444" : "#334155" }}>
              <TextInput
                style={{ flex:1, paddingVertical:13, color:"#FFF", fontSize:16 }}
                placeholder="Minimum 4 characters..."
                placeholderTextColor="#475569"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPwd}
                autoCapitalize="none"
                editable={!uploading}
              />
              <TouchableOpacity onPress={() => setShowPwd(s=>!s)} hitSlop={{ top:8, bottom:8, left:8, right:8 }}>
                <Text style={{ fontSize:20, paddingLeft:8 }}>{showPwd ? "🙈" : "👁️"}</Text>
              </TouchableOpacity>
            </View>
            {password.length > 0 && password.length < 4 && (
              <Text style={{ fontSize:12, color:"#EF4444" }}>Password must be at least 4 characters</Text>
            )}
            {password.length >= 4 && (
              <Text style={{ fontSize:12, color:"#86EFAC" }}>✓ Password set</Text>
            )}
          </View>
        )}

        <View style={{ height:20 }} />

        {/* Upload button */}
        <TouchableOpacity
          className={`py-4 rounded-2xl items-center ${uploading ? "bg-muted" : "bg-primary"}`}
          onPress={handleUpload} disabled={uploading} activeOpacity={0.85}>
          {uploading
            ? <View className="flex-row items-center gap-3"><ActivityIndicator color="#fff" size="small" /><Text className="text-base font-bold text-background">Uploading...</Text></View>
            : <Text className="text-base font-bold text-background">⬆️  Upload Document</Text>
          }
        </TouchableOpacity>

        <View className="bg-warning/10 border border-warning/20 rounded-xl p-4 mt-4">
          <Text className="text-sm text-foreground">
            <Text className="font-bold">🪙 Earn coins! </Text>
            You get +{COIN_REWARD} coins for every document you upload.
          </Text>
        </View>

      </ScrollView>
    </ScreenContainer>
  );
}
