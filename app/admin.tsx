import {
  View, Text, TouchableOpacity, ScrollView, ActivityIndicator,
  Alert, TextInput, Modal, RefreshControl, Switch, Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useState, useEffect, useCallback } from "react";
import { useAuthContext } from "@/lib/auth-context";
import * as ImagePicker from "expo-image-picker";
import {
  checkIsAdmin,
  getAdminStats,
  adminGetAllDocuments, adminDeleteDocument, adminToggleDocumentVisibility, adminUpdateDocument,
  adminGetAllUsers, adminUpdateUserCoins, adminBanUser, adminDeleteUser, adminAirdropCoins,
  adminGetAllGroups, adminDeleteGroup,
  adminGetAllWorkspaces, adminDeleteWorkspace,
  adminGetAnnouncements, adminCreateAnnouncement, adminDeleteAnnouncement, adminPinAnnouncement,
  getAppSettings, saveAppSettings,
  type AppSettings, DEFAULT_SETTINGS,
} from "@/lib/admin-service";

const CLOUD_NAME    = "dgn71auou";
const UPLOAD_PRESET = "studyhub_unsigned";

async function uploadImageToCloudinary(uri: string): Promise<string> {
  const form = new FormData();
  form.append("file", { uri, name: "banner.jpg", type: "image/jpeg" } as any);
  form.append("upload_preset", UPLOAD_PRESET);
  form.append("folder", "studyhub_banners");
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, { method: "POST", body: form });
  if (!res.ok) throw new Error("Banner upload failed");
  return (await res.json()).secure_url;
}

type Tab = "overview" | "documents" | "users" | "groups" | "announcements" | "settings";

const ANNO_TYPES = [
  { key: "info",    label: "ℹ️ Info",    bg: "#1D4ED8", txt: "#93C5FD" },
  { key: "success", label: "✅ Success", bg: "#166534", txt: "#86EFAC" },
  { key: "warning", label: "⚠️ Warning", bg: "#854D0E", txt: "#FDE68A" },
  { key: "urgent",  label: "🚨 Urgent",  bg: "#7F1D1D", txt: "#FCA5A5" },
];

export default function AdminPanel() {
  const { user } = useAuthContext();
  const router   = useRouter();

  // ── Auth guard (async Firestore check) ───────────────────────────────────
  const [adminChecked, setAdminChecked] = useState(false);
  const [adminOk,      setAdminOk]      = useState(false);

  useEffect(() => {
    if (!user?.uid) { setAdminChecked(true); return; }
    checkIsAdmin(user.uid).then(ok => { setAdminOk(ok); setAdminChecked(true); });
  }, [user?.uid]);

  // ── Data state ───────────────────────────────────────────────────────────
  const [activeTab,  setActiveTab]  = useState<Tab>("overview");
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats,      setStats]      = useState({ totalDocuments:0, totalUsers:0, totalWorkspaces:0, totalGroups:0 });
  const [documents,  setDocuments]  = useState<any[]>([]);
  const [users,      setUsers]      = useState<any[]>([]);
  const [groups,     setGroups]     = useState<any[]>([]);
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [appSettings,   setAppSettings]   = useState<AppSettings>(DEFAULT_SETTINGS);
  const [draftSettings, setDraftSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  // ── Modal state ──────────────────────────────────────────────────────────
  const [editDocModal, setEditDocModal] = useState(false);
  const [editingDoc,   setEditingDoc]   = useState<any>(null);
  const [coinModal,    setCoinModal]    = useState(false);
  const [editingUser,  setEditingUser]  = useState<any>(null);
  const [coinAmount,   setCoinAmount]   = useState("");
  const [airdropModal, setAirdropModal] = useState(false);
  const [airdropAmt,   setAirdropAmt]   = useState("10");
  const [airdropReason,setAirdropReason]= useState("Admin gift 🎁");
  const [airdropBusy,  setAirdropBusy]  = useState(false);
  const [annoModal,    setAnnoModal]    = useState(false);
  const [annoTitle,    setAnnoTitle]    = useState("");
  const [annoMessage,  setAnnoMessage]  = useState("");
  const [annoType,     setAnnoType]     = useState<"info"|"warning"|"success"|"urgent">("info");
  const [annoPinned,   setAnnoPinned]   = useState(false);
  const [annoSaving,   setAnnoSaving]   = useState(false);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [bannerBusy,   setBannerBusy]   = useState(false);
  const [docSearch,    setDocSearch]    = useState("");
  const [userSearch,   setUserSearch]   = useState("");

  // ── Load data ────────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    const errors: string[] = [];
    try { const s = await getAdminStats(); setStats(s); }
      catch(e:any) { errors.push("Stats — " + (e.code||e.message)); }
    try { const docs = await adminGetAllDocuments(); setDocuments(docs); }
      catch(e:any) { errors.push("Documents — " + (e.code||e.message)); }
    try { const u = await adminGetAllUsers(); setUsers(u); }
      catch(e:any) { errors.push("Users — " + (e.code||e.message)); }
    try { const g = await adminGetAllGroups(); setGroups(g); }
      catch(e:any) { errors.push("Groups — " + (e.code||e.message)); }
    try { const ws = await adminGetAllWorkspaces(); setWorkspaces(ws); }
      catch(e:any) { errors.push("Workspaces — " + (e.code||e.message)); }
    try { const ann = await adminGetAnnouncements(); setAnnouncements(ann); }
      catch(e:any) { errors.push("Announcements — " + (e.code||e.message)); }
    try { const sets = await getAppSettings(); setAppSettings(sets); setDraftSettings(sets); }
      catch(e:any) { errors.push("Settings — " + (e.code||e.message)); }
    if (errors.length > 0) {
      Alert.alert(
        "⚠️ Load errors (" + errors.length + ")",
        errors.join("\n") +
        "\n\n➤ Your UID: " + (user?.uid ?? "unknown") +
        "\n➤ Deploy rules: firebase deploy --only firestore:rules" +
        "\n➤ Ensure /admins/" + (user?.uid ?? "UID") + " exists in Firestore"
      );
    }
    setLoading(false); setRefreshing(false);
  }, [user?.uid]);

  useEffect(() => { if (adminOk) loadData(); }, [adminOk]);

  const onRefresh = () => { setRefreshing(true); loadData(); };

  // ── Loading / access denied ───────────────────────────────────────────────
  if (!adminChecked) {
    return (
      <SafeAreaView style={{ flex:1, backgroundColor:"#0F172A", alignItems:"center", justifyContent:"center" }}>
        <ActivityIndicator size="large" color="#6366F1" />
        <Text style={{ color:"#64748B", marginTop:12 }}>Checking access...</Text>
      </SafeAreaView>
    );
  }
  if (!adminOk) {
    return (
      <SafeAreaView style={{ flex:1, backgroundColor:"#0F172A", alignItems:"center", justifyContent:"center", padding:24 }}>
        <Text style={{ fontSize:48, marginBottom:16 }}>🚫</Text>
        <Text style={{ fontSize:22, fontWeight:"800", color:"#FFF", marginBottom:8 }}>Access Denied</Text>
        <Text style={{ fontSize:13, color:"#94A3B8", textAlign:"center", marginBottom:20, lineHeight:20 }}>
          Your UID is not in the admin list.{"\n"}Add it to ADMIN_UIDS in admin-service.ts{"\n"}or create /admins/{"{uid}"} in Firestore.
        </Text>
        <View style={{ backgroundColor:"#1E293B", borderRadius:12, padding:14, width:"100%", marginBottom:20 }}>
          <Text style={{ fontSize:11, color:"#6366F1", fontWeight:"700", marginBottom:4 }}>YOUR UID</Text>
          <Text style={{ fontSize:12, color:"#94A3B8", fontFamily:"monospace" }} selectable>{user?.uid ?? "Not logged in"}</Text>
        </View>
        <TouchableOpacity style={{ backgroundColor:"#6366F1", borderRadius:14, paddingHorizontal:24, paddingVertical:14 }} onPress={() => router.back()}>
          <Text style={{ color:"#FFF", fontWeight:"700" }}>← Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // ── Document actions ──────────────────────────────────────────────────────
  const handleDeleteDoc = (d: any) => Alert.alert("Delete Document", `Delete "${d.title}"?`, [
    { text:"Cancel", style:"cancel" },
    { text:"Delete", style:"destructive", onPress: async () => {
      try { await adminDeleteDocument(d.id); setDocuments(p => p.filter(x => x.id !== d.id)); }
      catch { Alert.alert("Error","Failed to delete"); }
    }},
  ]);
  const handleToggleVis = async (d: any) => {
    try {
      const v = await adminToggleDocumentVisibility(d.id, d.visibility);
      setDocuments(p => p.map(x => x.id === d.id ? { ...x, visibility:v } : x));
    } catch { Alert.alert("Error","Failed"); }
  };
  const handleSaveDoc = async () => {
    if (!editingDoc) return;
    try {
      await adminUpdateDocument(editingDoc.id, { title:editingDoc.title, description:editingDoc.description, category:editingDoc.category, subject:editingDoc.subject });
      setDocuments(p => p.map(x => x.id === editingDoc.id ? { ...x, ...editingDoc } : x));
      setEditDocModal(false);
      Alert.alert("✅ Saved","Document updated");
    } catch { Alert.alert("Error","Failed"); }
  };

  // ── User actions ──────────────────────────────────────────────────────────
  const handleBanUser = (u: any) => Alert.alert(u.banned ? "Unban" : "Ban", `${u.banned?"Unban":"Ban"} ${u.name||u.email}?`, [
    { text:"Cancel", style:"cancel" },
    { text:u.banned?"Unban":"Ban", style:"destructive", onPress: async () => {
      try { await adminBanUser(u.uid, !u.banned); setUsers(p => p.map(x => x.id===u.id ? { ...x, banned:!u.banned } : x)); }
      catch { Alert.alert("Error","Failed"); }
    }},
  ]);
  const handleDeleteUser = (u: any) => Alert.alert("Delete User", `Delete ${u.name||u.email}?`, [
    { text:"Cancel", style:"cancel" },
    { text:"Delete", style:"destructive", onPress: async () => {
      try { await adminDeleteUser(u.uid); setUsers(p => p.filter(x => x.id!==u.id)); }
      catch { Alert.alert("Error","Failed"); }
    }},
  ]);
  const handleSetCoins = async () => {
    const amt = parseInt(coinAmount);
    if (isNaN(amt)||amt<0) { Alert.alert("Invalid","Enter a valid amount"); return; }
    try {
      await adminUpdateUserCoins(editingUser.uid, amt);
      setUsers(p => p.map(u => u.id===editingUser.id ? { ...u, coins:amt } : u));
      setCoinModal(false);
      Alert.alert("✅ Done",`Set ${editingUser.name}'s coins to ${amt}`);
    } catch { Alert.alert("Error","Failed"); }
  };
  const handleAirdrop = async () => {
    const amt = parseInt(airdropAmt);
    if (isNaN(amt)||amt<=0) { Alert.alert("Invalid","Enter a valid amount"); return; }
    Alert.alert("Confirm Airdrop",`Give ${amt} coins to ALL ${users.length} users?`, [
      { text:"Cancel", style:"cancel" },
      { text:"🚀 Launch", onPress: async () => {
        setAirdropBusy(true);
        try {
          const count = await adminAirdropCoins(amt, airdropReason);
          setAirdropModal(false);
          Alert.alert("✅ Done!",`Gave ${amt} coins to ${count} users`);
          loadData();
        } catch { Alert.alert("Error","Airdrop failed"); }
        finally { setAirdropBusy(false); }
      }},
    ]);
  };

  // ── Group/workspace actions ───────────────────────────────────────────────
  const handleDeleteGroup = (g: any) => Alert.alert("Delete Group",`Delete "${g.name}"?`,[
    { text:"Cancel", style:"cancel" },
    { text:"Delete", style:"destructive", onPress: async () => {
      try { await adminDeleteGroup(g.id); setGroups(p => p.filter(x => x.id!==g.id)); }
      catch { Alert.alert("Error","Failed"); }
    }},
  ]);
  const handleDeleteWs = (w: any) => Alert.alert("Delete Workspace",`Delete "${w.name}"?`,[
    { text:"Cancel", style:"cancel" },
    { text:"Delete", style:"destructive", onPress: async () => {
      try { await adminDeleteWorkspace(w.id); setWorkspaces(p => p.filter(x => x.id!==w.id)); }
      catch { Alert.alert("Error","Failed"); }
    }},
  ]);

  // ── Announcement actions ──────────────────────────────────────────────────
  const handlePostAnnouncement = async () => {
    if (!annoTitle.trim()||!annoMessage.trim()) { Alert.alert("Missing fields","Fill title and message"); return; }
    setAnnoSaving(true);
    try {
      await adminCreateAnnouncement(annoTitle, annoMessage, user?.displayName||"Admin", annoType, annoPinned);
      setAnnoModal(false); setAnnoTitle(""); setAnnoMessage(""); setAnnoType("info"); setAnnoPinned(false);
      Alert.alert("✅ Posted!","Announcement is live on the home screen");
      loadData();
    } catch { Alert.alert("Error","Failed to post"); }
    finally { setAnnoSaving(false); }
  };
  const handleDeleteAnnouncement = (a: any) => Alert.alert("Delete","Remove this announcement?",[
    { text:"Cancel", style:"cancel" },
    { text:"Delete", style:"destructive", onPress: async () => {
      try { await adminDeleteAnnouncement(a.id); setAnnouncements(p => p.filter(x => x.id!==a.id)); }
      catch { Alert.alert("Error","Failed"); }
    }},
  ]);

  // ── Settings ──────────────────────────────────────────────────────────────
  const handlePickBanner = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert("Permission needed"); return; }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality:0.8 });
    if (res.canceled||!res.assets?.[0]) return;
    setBannerBusy(true);
    try {
      const url = await uploadImageToCloudinary(res.assets[0].uri);
      setDraftSettings(s => ({ ...s, bannerImageUrl:url, bannerEnabled:true }));
      Alert.alert("✅ Uploaded","Tap Save Settings to apply.");
    } catch { Alert.alert("Error","Upload failed"); }
    finally { setBannerBusy(false); }
  };
  const handleSaveSettings = async () => {
    setSettingsBusy(true);
    try {
      await saveAppSettings(draftSettings);
      setAppSettings(draftSettings);
      Alert.alert("✅ Saved","Settings applied instantly to all users");
    } catch { Alert.alert("Error","Failed to save"); }
    finally { setSettingsBusy(false); }
  };

  // ── Filtered lists ────────────────────────────────────────────────────────
  const filteredDocs  = documents.filter(d =>
    d.title?.toLowerCase().includes(docSearch.toLowerCase()) ||
    d.uploadedByName?.toLowerCase().includes(docSearch.toLowerCase())
  );
  const filteredUsers = users.filter(u =>
    u.name?.toLowerCase().includes(userSearch.toLowerCase()) ||
    u.email?.toLowerCase().includes(userSearch.toLowerCase())
  );

  const TABS: { key:Tab; icon:string; label:string }[] = [
    { key:"overview",      icon:"📊", label:"Overview" },
    { key:"documents",     icon:"📄", label:"Docs" },
    { key:"users",         icon:"👥", label:"Users" },
    { key:"groups",        icon:"💬", label:"Groups" },
    { key:"announcements", icon:"📢", label:"Alerts" },
    { key:"settings",      icon:"⚙️", label:"Settings" },
  ];

  const annoTypeInfo = ANNO_TYPES.find(t => t.key===annoType) ?? ANNO_TYPES[0];

  return (
    <SafeAreaView style={{ flex:1, backgroundColor:"#0F172A" }}>

      {/* Header */}
      <View style={{ flexDirection:"row", alignItems:"center", paddingHorizontal:16, paddingVertical:12, borderBottomWidth:1, borderBottomColor:"#1E293B", gap:12 }}>
        <TouchableOpacity style={S.iconBtn} onPress={() => router.back()}>
          <Text style={{ color:"#FFF", fontSize:16 }}>←</Text>
        </TouchableOpacity>
        <View style={{ flex:1 }}>
          <Text style={{ fontSize:18, fontWeight:"800", color:"#FFF" }}>Admin Panel</Text>
          <Text style={{ fontSize:11, color:"#6366F1" }}>Full Control Access</Text>
        </View>
        {appSettings.maintenanceMode && (
          <View style={{ backgroundColor:"#7F1D1D", borderRadius:8, paddingHorizontal:8, paddingVertical:4 }}>
            <Text style={{ color:"#FCA5A5", fontSize:10, fontWeight:"700" }}>🔧 MAINTENANCE</Text>
          </View>
        )}
        <View style={{ backgroundColor:"#6366F1", borderRadius:8, paddingHorizontal:10, paddingVertical:4 }}>
          <Text style={{ color:"#FFF", fontSize:11, fontWeight:"700" }}>ADMIN</Text>
        </View>
      </View>

      {/* Tab bar */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight:50, borderBottomWidth:1, borderBottomColor:"#1E293B" }}>
        <View style={{ flexDirection:"row", paddingHorizontal:12, paddingVertical:8, gap:6 }}>
          {TABS.map(t => (
            <TouchableOpacity key={t.key}
              style={{ flexDirection:"row", alignItems:"center", gap:5, paddingHorizontal:12, paddingVertical:6, borderRadius:10, backgroundColor: activeTab===t.key ? "#6366F1" : "#1E293B" }}
              onPress={() => setActiveTab(t.key)}>
              <Text style={{ fontSize:13 }}>{t.icon}</Text>
              <Text style={{ fontSize:12, fontWeight:"700", color: activeTab===t.key ? "#FFF" : "#64748B" }}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {loading ? (
        <View style={{ flex:1, alignItems:"center", justifyContent:"center" }}>
          <ActivityIndicator size="large" color="#6366F1" />
        </View>
      ) : (
        <ScrollView style={{ flex:1 }} contentContainerStyle={{ padding:16, paddingBottom:40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6366F1" />}>

          {/* ── OVERVIEW ── */}
          {activeTab==="overview" && (
            <View style={{ gap:16 }}>
              <Text style={S.sectionLabel}>Statistics</Text>
              <View style={{ flexDirection:"row", flexWrap:"wrap", gap:10 }}>
                {[
                  { icon:"📄", label:"Documents", value:stats.totalDocuments, color:"#3B82F6" },
                  { icon:"👥", label:"Users",      value:stats.totalUsers,     color:"#10B981" },
                  { icon:"🏢", label:"Workspaces", value:stats.totalWorkspaces,color:"#F59E0B" },
                  { icon:"💬", label:"Groups",     value:stats.totalGroups,    color:"#8B5CF6" },
                ].map(s => (
                  <View key={s.label} style={{ width:"47%", backgroundColor:"#1E293B", borderRadius:16, padding:16, borderLeftWidth:4, borderLeftColor:s.color }}>
                    <Text style={{ fontSize:26 }}>{s.icon}</Text>
                    <Text style={{ fontSize:28, fontWeight:"800", color:"#FFF", marginTop:6 }}>{s.value}</Text>
                    <Text style={{ fontSize:12, color:"#64748B" }}>{s.label}</Text>
                  </View>
                ))}
              </View>
              <Text style={[S.sectionLabel,{ marginTop:4 }]}>Quick Actions</Text>
              {[
                { icon:"📢", label:"Post Announcement",      action:() => { setActiveTab("announcements"); setTimeout(()=>setAnnoModal(true),100); } },
                { icon:"🚀", label:"Coin Airdrop to All",    action:() => setAirdropModal(true) },
                { icon:"⚙️", label:"App Settings & Banner",  action:() => setActiveTab("settings") },
                { icon:"📄", label:"Manage Documents",       action:() => setActiveTab("documents") },
                { icon:"👥", label:"Manage Users",           action:() => setActiveTab("users") },
                { icon:"💬", label:"Manage Groups",          action:() => setActiveTab("groups") },
              ].map(a => (
                <TouchableOpacity key={a.label} style={{ backgroundColor:"#1E293B", borderRadius:14, padding:14, flexDirection:"row", alignItems:"center", gap:12 }} onPress={a.action}>
                  <Text style={{ fontSize:22 }}>{a.icon}</Text>
                  <Text style={{ fontSize:14, fontWeight:"600", color:"#FFF", flex:1 }}>{a.label}</Text>
                  <Text style={{ color:"#475569", fontSize:18 }}>›</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* ── DOCUMENTS ── */}
          {activeTab==="documents" && (
            <View style={{ gap:12 }}>
              <TextInput style={S.search} placeholder="Search documents..." placeholderTextColor="#475569" value={docSearch} onChangeText={setDocSearch} />
              <Text style={S.count}>{filteredDocs.length} documents</Text>
              {filteredDocs.map(d => (
                <View key={d.id} style={S.card}>
                  <View style={{ flexDirection:"row", justifyContent:"space-between", alignItems:"flex-start" }}>
                    <Text style={{ fontSize:14, fontWeight:"700", color:"#FFF", flex:1 }} numberOfLines={2}>{d.title}</Text>
                    <View style={{ backgroundColor: d.visibility==="public" ? "#064E3B" : "#450A0A", borderRadius:6, paddingHorizontal:8, paddingVertical:3, marginLeft:8 }}>
                      <Text style={{ fontSize:10, color: d.visibility==="public" ? "#6EE7B7" : "#FCA5A5", fontWeight:"700" }}>{d.visibility?.toUpperCase()}</Text>
                    </View>
                  </View>
                  <Text style={{ fontSize:12, color:"#64748B" }}>📁 {d.category} · 👤 {d.uploadedByName} · ⬇️ {d.downloads??0}</Text>
                  <View style={{ flexDirection:"row", gap:8, flexWrap:"wrap" }}>
                    <TouchableOpacity style={[S.btn,{ backgroundColor:"#1D4ED8" }]} onPress={() => { setEditingDoc({...d}); setEditDocModal(true); }}>
                      <Text style={S.btnTxt}>✏️ Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[S.btn,{ backgroundColor: d.visibility==="public" ? "#854D0E" : "#166534" }]} onPress={() => handleToggleVis(d)}>
                      <Text style={S.btnTxt}>{d.visibility==="public" ? "🔒 Hide" : "🌐 Show"}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[S.btn,{ backgroundColor:"#7F1D1D" }]} onPress={() => handleDeleteDoc(d)}>
                      <Text style={S.btnTxt}>🗑️ Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
              {filteredDocs.length===0 && <Text style={S.empty}>No documents found</Text>}
            </View>
          )}

          {/* ── USERS ── */}
          {activeTab==="users" && (
            <View style={{ gap:12 }}>
              <View style={{ flexDirection:"row", gap:8 }}>
                <TextInput style={[S.search,{ flex:1 }]} placeholder="Search users..." placeholderTextColor="#475569" value={userSearch} onChangeText={setUserSearch} />
                <TouchableOpacity style={[S.btn,{ backgroundColor:"#7C3AED", paddingHorizontal:14 }]} onPress={() => setAirdropModal(true)}>
                  <Text style={S.btnTxt}>🚀 Airdrop</Text>
                </TouchableOpacity>
              </View>
              <Text style={S.count}>{filteredUsers.length} users</Text>
              {filteredUsers.map(u => (
                <View key={u.id} style={[S.card, u.banned ? { borderLeftWidth:3, borderLeftColor:"#EF4444" } : {}]}>
                  <View style={{ flexDirection:"row", alignItems:"center", gap:10 }}>
                    <View style={{ width:40, height:40, borderRadius:20, backgroundColor:"#6366F1", alignItems:"center", justifyContent:"center" }}>
                      <Text style={{ fontSize:18 }}>👤</Text>
                    </View>
                    <View style={{ flex:1 }}>
                      <Text style={{ fontSize:14, fontWeight:"700", color: u.banned ? "#EF4444" : "#FFF" }}>{u.name||"Unknown"} {u.banned?"🚫":""}</Text>
                      <Text style={{ fontSize:12, color:"#64748B" }}>{u.email}</Text>
                    </View>
                    <Text style={{ fontSize:13, color:"#F59E0B", fontWeight:"700" }}>🪙 {u.coins??0}</Text>
                  </View>
                  <Text style={{ fontSize:11, color:"#475569" }}>📄 {u.documentsUploaded??0} uploads · 👥 {u.groupsJoined??0} groups</Text>
                  <View style={{ flexDirection:"row", gap:8, flexWrap:"wrap" }}>
                    <TouchableOpacity style={[S.btn,{ backgroundColor:"#854D0E" }]} onPress={() => { setEditingUser(u); setCoinAmount(String(u.coins??0)); setCoinModal(true); }}>
                      <Text style={S.btnTxt}>🪙 Set Coins</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[S.btn,{ backgroundColor: u.banned ? "#166534" : "#7F1D1D" }]} onPress={() => handleBanUser(u)}>
                      <Text style={S.btnTxt}>{u.banned ? "✅ Unban" : "🚫 Ban"}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[S.btn,{ backgroundColor:"#450A0A" }]} onPress={() => handleDeleteUser(u)}>
                      <Text style={S.btnTxt}>🗑️ Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
              {filteredUsers.length===0 && <Text style={S.empty}>No users found</Text>}
            </View>
          )}

          {/* ── GROUPS ── */}
          {activeTab==="groups" && (
            <View style={{ gap:12 }}>
              <Text style={S.sectionLabel}>Workspaces ({workspaces.length})</Text>
              {workspaces.map(w => (
                <View key={w.id} style={S.card}>
                  <Text style={{ fontSize:14, fontWeight:"700", color:"#FFF" }}>🏢 {w.name}</Text>
                  <Text style={{ fontSize:12, color:"#64748B" }}>By {w.createdByName} · {w.memberCount??0} members</Text>
                  <TouchableOpacity style={[S.btn,{ backgroundColor:"#7F1D1D", alignSelf:"flex-start" }]} onPress={() => handleDeleteWs(w)}>
                    <Text style={S.btnTxt}>🗑️ Delete</Text>
                  </TouchableOpacity>
                </View>
              ))}
              {workspaces.length===0 && <Text style={S.empty}>No workspaces</Text>}
              <Text style={[S.sectionLabel,{ marginTop:8 }]}>Groups ({groups.length})</Text>
              {groups.map(g => (
                <View key={g.id} style={S.card}>
                  <Text style={{ fontSize:14, fontWeight:"700", color:"#FFF" }}>👥 {g.name}</Text>
                  <Text style={{ fontSize:12, color:"#64748B" }} numberOfLines={1}>{g.description}</Text>
                  <Text style={{ fontSize:11, color:"#475569" }}>By {g.createdByName} · {g.memberCount??0} members</Text>
                  <TouchableOpacity style={[S.btn,{ backgroundColor:"#7F1D1D", alignSelf:"flex-start" }]} onPress={() => handleDeleteGroup(g)}>
                    <Text style={S.btnTxt}>🗑️ Delete</Text>
                  </TouchableOpacity>
                </View>
              ))}
              {groups.length===0 && <Text style={S.empty}>No groups</Text>}
            </View>
          )}

          {/* ── ANNOUNCEMENTS ── */}
          {activeTab==="announcements" && (
            <View style={{ gap:12 }}>
              <TouchableOpacity style={{ backgroundColor:"#6366F1", borderRadius:14, padding:16, alignItems:"center" }} onPress={() => setAnnoModal(true)}>
                <Text style={{ color:"#FFF", fontWeight:"700", fontSize:15 }}>📢 Post New Announcement</Text>
              </TouchableOpacity>
              {announcements.length===0 && <Text style={S.empty}>No announcements. Post one — it appears live on the home screen.</Text>}
              {announcements.map(ann => {
                const t = ANNO_TYPES.find(x => x.key===ann.type) ?? ANNO_TYPES[0];
                return (
                  <View key={ann.id} style={[S.card, { borderLeftWidth:4, borderLeftColor:t.bg }]}>
                    <View style={{ flexDirection:"row", gap:6, flexWrap:"wrap" }}>
                      <View style={{ backgroundColor:t.bg, borderRadius:6, paddingHorizontal:7, paddingVertical:2 }}>
                        <Text style={{ fontSize:10, color:t.txt, fontWeight:"700" }}>{t.label}</Text>
                      </View>
                      {ann.pinned && <View style={{ backgroundColor:"#7C3AED", borderRadius:6, paddingHorizontal:7, paddingVertical:2 }}><Text style={{ fontSize:10, color:"#DDD6FE", fontWeight:"700" }}>📌 PINNED</Text></View>}
                    </View>
                    <Text style={{ fontSize:15, fontWeight:"700", color:"#FFF" }}>{ann.title}</Text>
                    <Text style={{ fontSize:13, color:"#94A3B8", lineHeight:20 }}>{ann.message}</Text>
                    <Text style={{ fontSize:11, color:"#475569" }}>By {ann.adminName}</Text>
                    <View style={{ flexDirection:"row", gap:8 }}>
                      <TouchableOpacity style={[S.btn,{ backgroundColor: ann.pinned ? "#334155" : "#7C3AED" }]}
                        onPress={async () => { await adminPinAnnouncement(ann.id,!ann.pinned); loadData(); }}>
                        <Text style={S.btnTxt}>{ann.pinned ? "📌 Unpin" : "📌 Pin"}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={[S.btn,{ backgroundColor:"#7F1D1D" }]} onPress={() => handleDeleteAnnouncement(ann)}>
                        <Text style={S.btnTxt}>🗑️ Delete</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* ── SETTINGS ── */}
          {activeTab==="settings" && (
            <View style={{ gap:16 }}>
              {/* Maintenance */}
              <View style={S.settCard}>
                <Text style={S.settTitle}>🔧 Maintenance Mode</Text>
                <Text style={S.settSub}>All users see a maintenance screen when ON.</Text>
                <View style={{ flexDirection:"row", alignItems:"center", justifyContent:"space-between", marginTop:12 }}>
                  <Text style={{ color: draftSettings.maintenanceMode ? "#FCA5A5" : "#64748B", fontWeight:"700" }}>
                    {draftSettings.maintenanceMode ? "🔴 ON — App blocked" : "🟢 App is Live"}
                  </Text>
                  <Switch value={draftSettings.maintenanceMode} onValueChange={v => setDraftSettings(s=>({...s,maintenanceMode:v}))}
                    trackColor={{ false:"#334155", true:"#7F1D1D" }} thumbColor={draftSettings.maintenanceMode?"#EF4444":"#64748B"} />
                </View>
                {draftSettings.maintenanceMode && (
                  <TextInput style={[S.settInput,{ marginTop:10 }]} placeholder="Maintenance message..." placeholderTextColor="#475569"
                    value={draftSettings.maintenanceMessage} onChangeText={v => setDraftSettings(s=>({...s,maintenanceMessage:v}))} multiline />
                )}
              </View>

              {/* Banner */}
              <View style={S.settCard}>
                <Text style={S.settTitle}>🖼️ Home Screen Banner</Text>
                <Text style={S.settSub}>Popup image shown when users open the app.</Text>
                <View style={{ flexDirection:"row", alignItems:"center", justifyContent:"space-between", marginTop:12 }}>
                  <Text style={{ color: draftSettings.bannerEnabled ? "#86EFAC" : "#64748B", fontWeight:"700" }}>
                    {draftSettings.bannerEnabled ? "🟢 Banner Active" : "⚫ Inactive"}
                  </Text>
                  <Switch value={draftSettings.bannerEnabled} onValueChange={v => setDraftSettings(s=>({...s,bannerEnabled:v}))}
                    trackColor={{ false:"#334155", true:"#166534" }} thumbColor={draftSettings.bannerEnabled?"#10B981":"#64748B"} />
                </View>
                <Text style={[S.settLabel,{ marginTop:12 }]}>Banner Image</Text>
                <TouchableOpacity style={{ backgroundColor:"#0F172A", borderRadius:12, overflow:"hidden", height: draftSettings.bannerImageUrl ? 150 : 70, alignItems:"center", justifyContent:"center", borderWidth:1, borderColor:"#334155" }}
                  onPress={handlePickBanner} disabled={bannerBusy}>
                  {bannerBusy ? <ActivityIndicator color="#6366F1" /> :
                    draftSettings.bannerImageUrl ? (
                      <Image source={{ uri:draftSettings.bannerImageUrl }} style={{ width:"100%", height:"100%" }} resizeMode="cover" />
                    ) : (
                      <Text style={{ color:"#475569", fontSize:13 }}>📷 Tap to upload image</Text>
                    )
                  }
                </TouchableOpacity>
                {draftSettings.bannerImageUrl && (
                  <TouchableOpacity onPress={() => setDraftSettings(s=>({...s,bannerImageUrl:""}))} style={{ marginTop:6, alignSelf:"flex-end" }}>
                    <Text style={{ color:"#EF4444", fontSize:12 }}>✕ Remove</Text>
                  </TouchableOpacity>
                )}
                <Text style={[S.settLabel,{marginTop:10}]}>Banner Title (optional)</Text>
                <TextInput style={S.settInput} placeholder="e.g. Special Offer!" placeholderTextColor="#475569"
                  value={draftSettings.bannerTitle} onChangeText={v => setDraftSettings(s=>({...s,bannerTitle:v}))} />
              </View>

              {/* Coin rewards */}
              <View style={S.settCard}>
                <Text style={S.settTitle}>🪙 Coin Rewards</Text>
                <View style={{ gap:10, marginTop:10 }}>
                  {[
                    { label:"Welcome Bonus", key:"welcomeBonus" },
                    { label:"Daily Login",   key:"dailyBonus" },
                    { label:"Upload Reward", key:"uploadBonus" },
                  ].map(f => (
                    <View key={f.key} style={{ flexDirection:"row", alignItems:"center", justifyContent:"space-between" }}>
                      <Text style={{ color:"#94A3B8", fontSize:13 }}>{f.label}</Text>
                      <TextInput style={S.numInput} value={String((draftSettings as any)[f.key])}
                        onChangeText={v => setDraftSettings(s=>({...s,[f.key]:parseInt(v)||0}))} keyboardType="numeric" />
                    </View>
                  ))}
                  <Text style={[S.settLabel,{ marginTop:6 }]}>Download Costs</Text>
                  {([["Notes 📝","notes"],["Books 📗","books"],["Papers 📄","papers"]] as const).map(([lbl,k]) => (
                    <View key={k} style={{ flexDirection:"row", alignItems:"center", justifyContent:"space-between" }}>
                      <Text style={{ color:"#94A3B8", fontSize:13 }}>{lbl}</Text>
                      <TextInput style={S.numInput} value={String(draftSettings.downloadCosts[k])}
                        onChangeText={v => setDraftSettings(s=>({...s,downloadCosts:{...s.downloadCosts,[k]:parseInt(v)||0}}))} keyboardType="numeric" />
                    </View>
                  ))}
                </View>
              </View>

              <TouchableOpacity style={{ backgroundColor:"#6366F1", borderRadius:16, padding:18, alignItems:"center" }} onPress={handleSaveSettings} disabled={settingsBusy}>
                {settingsBusy ? <ActivityIndicator color="#FFF" /> : <Text style={{ color:"#FFF", fontWeight:"800", fontSize:16 }}>💾 Save Settings</Text>}
              </TouchableOpacity>
            </View>
          )}

        </ScrollView>
      )}

      {/* ── EDIT DOC MODAL ── */}
      <Modal visible={editDocModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex:1, backgroundColor:"#0F172A" }}>
          <View style={{ padding:16, borderBottomWidth:1, borderBottomColor:"#1E293B", flexDirection:"row", alignItems:"center" }}>
            <TouchableOpacity onPress={() => setEditDocModal(false)}><Text style={{ color:"#6366F1", fontSize:16, fontWeight:"600" }}>Cancel</Text></TouchableOpacity>
            <Text style={{ flex:1, fontSize:17, fontWeight:"700", color:"#FFF", textAlign:"center" }}>Edit Document</Text>
            <TouchableOpacity onPress={handleSaveDoc}><Text style={{ color:"#6366F1", fontSize:16, fontWeight:"700" }}>Save</Text></TouchableOpacity>
          </View>
          <ScrollView style={{ padding:16 }} contentContainerStyle={{ gap:14 }}>
            {editingDoc && (
              <>
                {[{label:"Title",key:"title",multi:false},{label:"Description",key:"description",multi:true},{label:"Subject",key:"subject",multi:false}].map(f => (
                  <View key={f.key} style={{ gap:6 }}>
                    <Text style={S.settLabel}>{f.label}</Text>
                    <TextInput style={[S.settInput, f.multi?{minHeight:100,textAlignVertical:"top"}:{}]}
                      value={editingDoc[f.key]} onChangeText={v => setEditingDoc((p:any)=>({...p,[f.key]:v}))} multiline={f.multi} />
                  </View>
                ))}
                <View style={{ gap:6 }}>
                  <Text style={S.settLabel}>Category</Text>
                  <View style={{ flexDirection:"row", gap:8 }}>
                    {["notes","books","papers"].map(cat => (
                      <TouchableOpacity key={cat} style={{ flex:1, paddingVertical:10, borderRadius:10, alignItems:"center", backgroundColor: editingDoc.category===cat ? "#6366F1" : "#1E293B" }}
                        onPress={() => setEditingDoc((p:any)=>({...p,category:cat}))}>
                        <Text style={{ color: editingDoc.category===cat ? "#FFF" : "#64748B", fontWeight:"600", textTransform:"capitalize" }}>{cat}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ── ANNOUNCEMENT MODAL ── */}
      <Modal visible={annoModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex:1, backgroundColor:"#0F172A" }}>
          <View style={{ padding:16, borderBottomWidth:1, borderBottomColor:"#1E293B", flexDirection:"row", alignItems:"center" }}>
            <TouchableOpacity onPress={() => setAnnoModal(false)}><Text style={{ color:"#6366F1", fontSize:16, fontWeight:"600" }}>Cancel</Text></TouchableOpacity>
            <Text style={{ flex:1, fontSize:17, fontWeight:"700", color:"#FFF", textAlign:"center" }}>New Announcement</Text>
            <TouchableOpacity onPress={handlePostAnnouncement} disabled={annoSaving}>
              {annoSaving ? <ActivityIndicator color="#6366F1" /> : <Text style={{ color:"#6366F1", fontSize:16, fontWeight:"700" }}>Post</Text>}
            </TouchableOpacity>
          </View>
          <ScrollView style={{ padding:16 }} contentContainerStyle={{ gap:16 }} keyboardShouldPersistTaps="handled">
            <View style={{ gap:6 }}>
              <Text style={S.settLabel}>Type</Text>
              <View style={{ flexDirection:"row", gap:6 }}>
                {ANNO_TYPES.map(t => (
                  <TouchableOpacity key={t.key} style={{ flex:1, backgroundColor: annoType===t.key ? t.bg : "#1E293B", borderRadius:8, paddingVertical:8, alignItems:"center" }} onPress={() => setAnnoType(t.key as any)}>
                    <Text style={{ color: annoType===t.key ? t.txt : "#64748B", fontWeight:"600", fontSize:11 }}>{t.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <View style={{ gap:6 }}>
              <Text style={S.settLabel}>Title *</Text>
              <TextInput style={S.settInput} placeholder="Announcement title..." placeholderTextColor="#475569" value={annoTitle} onChangeText={setAnnoTitle} />
            </View>
            <View style={{ gap:6 }}>
              <Text style={S.settLabel}>Message *</Text>
              <TextInput style={[S.settInput,{minHeight:100,textAlignVertical:"top"}]} placeholder="Write your message..." placeholderTextColor="#475569" value={annoMessage} onChangeText={setAnnoMessage} multiline />
            </View>
            <View style={{ flexDirection:"row", alignItems:"center", justifyContent:"space-between", backgroundColor:"#1E293B", borderRadius:12, padding:14 }}>
              <View>
                <Text style={{ color:"#FFF", fontWeight:"700" }}>📌 Pin to top of home screen</Text>
                <Text style={{ color:"#64748B", fontSize:12, marginTop:2 }}>Pinned posts appear first</Text>
              </View>
              <Switch value={annoPinned} onValueChange={setAnnoPinned} trackColor={{ false:"#334155", true:"#7C3AED" }} thumbColor={annoPinned?"#A78BFA":"#64748B"} />
            </View>
            {/* Live preview */}
            {annoTitle.trim() ? (
              <View style={{ gap:6 }}>
                <Text style={S.settLabel}>Preview</Text>
                <View style={{ backgroundColor:"#1E293B", borderRadius:14, padding:14, borderLeftWidth:4, borderLeftColor:annoTypeInfo.bg, gap:6 }}>
                  <View style={{ flexDirection:"row", gap:6 }}>
                    <View style={{ backgroundColor:annoTypeInfo.bg, borderRadius:6, paddingHorizontal:7, paddingVertical:2 }}>
                      <Text style={{ fontSize:10, color:annoTypeInfo.txt, fontWeight:"700" }}>{annoTypeInfo.label}</Text>
                    </View>
                    {annoPinned && <View style={{ backgroundColor:"#7C3AED", borderRadius:6, paddingHorizontal:7, paddingVertical:2 }}><Text style={{ fontSize:10, color:"#DDD6FE", fontWeight:"700" }}>📌 PINNED</Text></View>}
                  </View>
                  <Text style={{ fontSize:15, fontWeight:"700", color:"#FFF" }}>{annoTitle}</Text>
                  {annoMessage ? <Text style={{ fontSize:13, color:"#94A3B8" }}>{annoMessage}</Text> : null}
                </View>
              </View>
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ── COINS MODAL ── */}
      <Modal visible={coinModal} transparent animationType="fade">
        <View style={{ flex:1, backgroundColor:"rgba(0,0,0,0.75)", alignItems:"center", justifyContent:"center", padding:24 }}>
          <View style={{ backgroundColor:"#1E293B", borderRadius:20, padding:24, width:"100%", gap:14 }}>
            <Text style={{ fontSize:18, fontWeight:"800", color:"#FFF" }}>Set Coins — {editingUser?.name}</Text>
            <TextInput style={{ backgroundColor:"#0F172A", borderRadius:12, paddingHorizontal:14, paddingVertical:14, color:"#FFF", fontSize:22, fontWeight:"700", textAlign:"center" }}
              value={coinAmount} onChangeText={setCoinAmount} keyboardType="numeric" placeholder="0" placeholderTextColor="#475569" />
            <View style={{ flexDirection:"row", gap:8 }}>
              {[10,50,100,500].map(n => (
                <TouchableOpacity key={n} style={{ flex:1, backgroundColor:"#334155", borderRadius:10, paddingVertical:10, alignItems:"center" }} onPress={() => setCoinAmount(String(n))}>
                  <Text style={{ color:"#94A3B8", fontWeight:"600" }}>+{n}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ flexDirection:"row", gap:10 }}>
              <TouchableOpacity style={{ flex:1, backgroundColor:"#334155", borderRadius:12, padding:14, alignItems:"center" }} onPress={() => setCoinModal(false)}>
                <Text style={{ color:"#94A3B8", fontWeight:"600" }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={{ flex:1, backgroundColor:"#6366F1", borderRadius:12, padding:14, alignItems:"center" }} onPress={handleSetCoins}>
                <Text style={{ color:"#FFF", fontWeight:"700" }}>Set Coins</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── AIRDROP MODAL ── */}
      <Modal visible={airdropModal} transparent animationType="fade">
        <View style={{ flex:1, backgroundColor:"rgba(0,0,0,0.75)", alignItems:"center", justifyContent:"center", padding:24 }}>
          <View style={{ backgroundColor:"#1E293B", borderRadius:20, padding:24, width:"100%", gap:14 }}>
            <Text style={{ fontSize:32, textAlign:"center" }}>🚀</Text>
            <Text style={{ fontSize:18, fontWeight:"800", color:"#FFF", textAlign:"center" }}>Coin Airdrop</Text>
            <Text style={{ fontSize:13, color:"#64748B", textAlign:"center" }}>Give coins to ALL {users.length} users at once</Text>
            <View style={{ gap:6 }}>
              <Text style={S.settLabel}>Coins per user</Text>
              <TextInput style={{ backgroundColor:"#0F172A", borderRadius:12, paddingHorizontal:14, paddingVertical:14, color:"#FFF", fontSize:22, fontWeight:"700", textAlign:"center" }}
                value={airdropAmt} onChangeText={setAirdropAmt} keyboardType="numeric" placeholder="10" placeholderTextColor="#475569" />
            </View>
            <View style={{ flexDirection:"row", gap:8 }}>
              {[5,10,25,50].map(n => (
                <TouchableOpacity key={n} style={{ flex:1, backgroundColor:"#334155", borderRadius:10, paddingVertical:10, alignItems:"center" }} onPress={() => setAirdropAmt(String(n))}>
                  <Text style={{ color:"#94A3B8", fontWeight:"600" }}>+{n}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ gap:6 }}>
              <Text style={S.settLabel}>Reason</Text>
              <TextInput style={S.settInput} value={airdropReason} onChangeText={setAirdropReason} placeholder="Admin gift 🎁" placeholderTextColor="#475569" />
            </View>
            <View style={{ flexDirection:"row", gap:10 }}>
              <TouchableOpacity style={{ flex:1, backgroundColor:"#334155", borderRadius:12, padding:14, alignItems:"center" }} onPress={() => setAirdropModal(false)}>
                <Text style={{ color:"#94A3B8", fontWeight:"600" }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={{ flex:1, backgroundColor:"#7C3AED", borderRadius:12, padding:14, alignItems:"center" }} onPress={handleAirdrop} disabled={airdropBusy}>
                {airdropBusy ? <ActivityIndicator color="#FFF" /> : <Text style={{ color:"#FFF", fontWeight:"700" }}>🚀 Launch</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const S = {
  iconBtn:      { width:36, height:36, backgroundColor:"#1E293B", borderRadius:10, alignItems:"center" as const, justifyContent:"center" as const },
  sectionLabel: { fontSize:12, fontWeight:"700" as const, color:"#94A3B8", textTransform:"uppercase" as const, letterSpacing:0.8 },
  count:        { fontSize:13, color:"#64748B" },
  empty:        { color:"#475569", textAlign:"center" as const, marginTop:30, lineHeight:22 },
  card:         { backgroundColor:"#1E293B", borderRadius:14, padding:14, gap:8 as any },
  btn:          { borderRadius:8, paddingHorizontal:12, paddingVertical:7 },
  btnTxt:       { color:"#FFF", fontSize:12, fontWeight:"600" as const },
  search:       { backgroundColor:"#1E293B", borderRadius:12, paddingHorizontal:14, paddingVertical:12, color:"#FFF" as const, fontSize:14 },
  settCard:     { backgroundColor:"#1E293B", borderRadius:16, padding:16, gap:4 as any },
  settTitle:    { fontSize:15, fontWeight:"700" as const, color:"#FFF" },
  settSub:      { fontSize:12, color:"#64748B", marginTop:2 },
  settLabel:    { fontSize:12, fontWeight:"600" as const, color:"#94A3B8" },
  settInput:    { backgroundColor:"#0F172A", borderRadius:12, paddingHorizontal:14, paddingVertical:12, color:"#FFF" as const, fontSize:14, borderWidth:1, borderColor:"#334155" },
  numInput:     { backgroundColor:"#0F172A", borderRadius:8, paddingHorizontal:12, paddingVertical:8, color:"#FFF" as const, fontSize:14, fontWeight:"700" as const, minWidth:70, textAlign:"center" as const, borderWidth:1, borderColor:"#334155" },
};
