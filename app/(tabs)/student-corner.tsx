import {
  View, Text, TouchableOpacity, ScrollView, TextInput,
  ActivityIndicator, Alert, Modal, FlatList,
  KeyboardAvoidingView, Platform,
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuthContext } from "@/lib/auth-context";
import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import {
  getUserWorkspaces, createWorkspace, joinWorkspace,
  getUserGroups,    createGroup,    joinGroup,
  getUserProfile,
  type Workspace, type Group,
} from "@/lib/firestore-service";
import {
  collection, query, where, orderBy, onSnapshot,
  addDoc, updateDoc, doc, getDocs, Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

type Tab = "workspaces" | "groups";

// ── Main ───────────────────────────────────────────────────────────────────────
export default function StudentCornerScreen() {
  const { user } = useAuthContext();
  const router   = useRouter();

  const [tab,        setTab]        = useState<Tab>("workspaces");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [groups,     setGroups]     = useState<Group[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [userProfile, setUserProfile] = useState<any>(null);

  // Member name cache: uid → displayName
  const [nameCache, setNameCache] = useState<Record<string, string>>({});

  // Modals
  const [createWsModal,  setCreateWsModal]  = useState(false);
  const [createGrpModal, setCreateGrpModal] = useState(false);
  const [joinWsModal,    setJoinWsModal]    = useState(false);
  const [chatModal,      setChatModal]      = useState(false);
  const [activeGroup,    setActiveGroup]    = useState<Group | null>(null);

  // Create workspace form
  const [wsName, setWsName] = useState("");
  const [wsDesc, setWsDesc] = useState("");

  // Create group form
  const [grpName,  setGrpName]  = useState("");
  const [grpDesc,  setGrpDesc]  = useState("");
  const [grpWsId,  setGrpWsId]  = useState("");

  // Join form
  const [joinId, setJoinId] = useState("");
  const [joinType, setJoinType] = useState<"workspace" | "group">("workspace");

  // Chat
  const [messages,  setMessages]  = useState<any[]>([]);
  const [msgText,   setMsgText]   = useState("");
  const [sending,   setSending]   = useState(false);
  const chatScrollRef = useRef<ScrollView>(null);
  const chatUnsubRef  = useRef<(() => void) | null>(null);

  const [busy, setBusy] = useState(false);

  // Member bottom sheet
  const [memberSheet,      setMemberSheet]      = useState(false);
  const [memberSheetTitle, setMemberSheetTitle] = useState("");
  const [memberSheetList,  setMemberSheetList]  = useState<string[]>([]);

  // ── Load names for member UIDs ────────────────────────────────────────────
  const resolveNames = useCallback(async (uids: string[]) => {
    if (uids.length === 0) return;
    try {
      const snaps = await getDocs(collection(db, "users"));
      const map: Record<string, string> = {};
      snaps.docs.forEach(d => {
        const data = d.data();
        const uid  = data.uid || d.id;
        if (uid) map[uid] = data.name || data.email || "Student";
      });
      setNameCache(map);
    } catch {}
  }, []);

  // ── Load data ────────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    if (!user?.uid) { setLoading(false); return; }
    try {
      const [ws, gs] = await Promise.all([
        getUserWorkspaces(user.uid),
        getUserGroups(user.uid),
      ]);
      setWorkspaces(ws);
      setGroups(gs);
      // Resolve all member names
      const allUids = [
        ...ws.flatMap(w => w.members),
        ...gs.flatMap(g => g.members),
      ];
      resolveNames([...new Set(allUids)]);
      // Load own profile for member sheet display name
      try {
        const p = await getUserProfile(user.uid);
        setUserProfile(p);
      } catch {}
    } catch (e: any) {
      Alert.alert("Error", e.message ?? "Failed to load");
    } finally { setLoading(false); }
  }, [user?.uid]);

  useFocusEffect(useCallback(() => { loadData(); }, [loadData]));

  // ── Create workspace ─────────────────────────────────────────────────────
  const handleCreateWorkspace = async () => {
    if (!wsName.trim() || !user) return;
    setBusy(true);
    try {
      await createWorkspace({
        name: wsName.trim(),
        description: wsDesc.trim(),
        createdBy: user.uid,
        createdByName: user.displayName || "Student",
        members: [user.uid],
        memberCount: 1,
      });
      setWsName(""); setWsDesc("");
      setCreateWsModal(false);
      loadData();
    } catch (e: any) { Alert.alert("Error", e.message); }
    finally { setBusy(false); }
  };

  // ── Create group ─────────────────────────────────────────────────────────
  const handleCreateGroup = async () => {
    if (!grpName.trim() || !user) return;
    setBusy(true);
    try {
      await createGroup({
        name: grpName.trim(),
        description: grpDesc.trim(),
        workspaceId: grpWsId,
        createdBy: user.uid,
        createdByName: user.displayName || "Student",
        members: [user.uid],
        memberCount: 1,
      });
      setGrpName(""); setGrpDesc(""); setGrpWsId("");
      setCreateGrpModal(false);
      loadData();
    } catch (e: any) { Alert.alert("Error", e.message); }
    finally { setBusy(false); }
  };

  // ── Join workspace/group by ID ────────────────────────────────────────────
  const handleJoin = async () => {
    if (!joinId.trim() || !user) return;
    setBusy(true);
    try {
      if (joinType === "workspace") {
        await joinWorkspace(joinId.trim(), user.uid);
        Alert.alert("✅ Joined!", "You are now a member of this workspace.");
      } else {
        await joinGroup(joinId.trim(), user.uid);
        Alert.alert("✅ Joined!", "You are now a member of this group.");
      }
      setJoinId(""); setJoinWsModal(false);
      loadData();
    } catch (e: any) { Alert.alert("Error", e.message ?? "Not found or already joined"); }
    finally { setBusy(false); }
  };

  // ── Open chat ─────────────────────────────────────────────────────────────
  const openChat = (group: Group) => {
    setActiveGroup(group);
    setMessages([]);
    setChatModal(true);

    if (chatUnsubRef.current) chatUnsubRef.current();
    try {
      const q = query(
        collection(db, "messages"),
        where("chatId", "==", group.id),
        orderBy("timestamp", "asc")
      );
      chatUnsubRef.current = onSnapshot(q, snap => {
        const msgs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setMessages(msgs);
        setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 80);
      });
    } catch {}
  };

  const closeChat = () => {
    if (chatUnsubRef.current) { chatUnsubRef.current(); chatUnsubRef.current = null; }
    setChatModal(false);
    setActiveGroup(null);
    setMsgText("");
  };

  const sendMessage = async () => {
    if (!msgText.trim() || !activeGroup || !user) return;
    setSending(true);
    const text = msgText.trim();
    setMsgText("");
    try {
      const senderName = user.displayName || nameCache[user.uid] || "Student";
      await addDoc(collection(db, "messages"), {
        chatId: activeGroup.id,
        senderId: user.uid,
        senderName,
        text,
        timestamp: Timestamp.now(),
      });
      // Update lastMessage on group
      await updateDoc(doc(db, "groups", activeGroup.id), {
        lastMessage: text,
        lastMessageTime: Timestamp.now(),
      });
      // Notify other members
      const others = activeGroup.members.filter(m => m !== user.uid);
      await Promise.all(others.map(uid =>
        addDoc(collection(db, "notifications"), {
          uid,
          type: "message",
          groupId: activeGroup.id,
          groupName: activeGroup.name,
          senderName,
          preview: text.length > 60 ? text.slice(0, 60) + "…" : text,
          read: false,
          createdAt: Timestamp.now(),
        })
      ));
    } catch (e: any) {
      Alert.alert("Error", "Could not send: " + e.message);
    } finally { setSending(false); }
  };

  const memberLabel = (members: string[]) => {
    if (!members || members.length === 0) return "No members";
    const names = members
      .slice(0, 3)
      .map(uid => uid === user?.uid ? "You" : (nameCache[uid] || "Member"));
    const extra = members.length > 3 ? ` +${members.length - 3} more` : "";
    return names.join(", ") + extra;
  };

  const fmtTime = (ts: any) => {
    if (!ts) return "";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    const diff = Date.now() - d.getTime();
    if (diff < 60000) return "just now";
    if (diff < 3600000) return Math.floor(diff / 60000) + "m";
    if (diff < 86400000) return Math.floor(diff / 3600000) + "h";
    return d.toLocaleDateString();
  };

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <ScreenContainer>

      {/* Header */}
      <View className="bg-surface border-b border-border px-4 pt-4 pb-4">
        <View className="flex-row items-center justify-between mb-4">
          <View>
            <Text className="text-2xl font-bold text-foreground">Student Corner</Text>
            <Text className="text-sm text-muted mt-0.5">Collaborate & connect</Text>
          </View>
          <View className="flex-row gap-2">
            <TouchableOpacity
              className="bg-background border border-border rounded-xl px-3 py-2"
              onPress={() => setJoinWsModal(true)}>
              <Text className="text-foreground text-sm font-semibold">Join</Text>
            </TouchableOpacity>
            <TouchableOpacity
              className="bg-primary rounded-xl px-3 py-2"
              onPress={() => tab === "workspaces" ? setCreateWsModal(true) : setCreateGrpModal(true)}>
              <Text className="text-background text-sm font-bold">+ New</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Tabs */}
        <View className="flex-row gap-2">
          {(["workspaces", "groups"] as Tab[]).map(t => (
            <TouchableOpacity key={t}
              className={`flex-1 py-2.5 rounded-xl items-center ${tab === t ? "bg-primary" : "bg-background border border-border"}`}
              onPress={() => setTab(t)}>
              <Text className={`text-sm font-bold ${tab === t ? "text-background" : "text-muted"}`}>
                {t === "workspaces" ? "🏢 Workspaces" : "💬 Groups"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#6366F1" />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}>

          {/* ── WORKSPACES ── */}
          {tab === "workspaces" && (
            <>
              <Text className="text-xs text-muted mb-1">
                Workspaces are private libraries — only members can see uploaded documents.
              </Text>
              {workspaces.length === 0 ? (
                <View className="items-center py-16 gap-3">
                  <Text className="text-5xl">🏢</Text>
                  <Text className="text-lg font-bold text-foreground">No Workspaces Yet</Text>
                  <Text className="text-sm text-muted text-center">Create a workspace or join one with an ID.</Text>
                  <TouchableOpacity className="bg-primary rounded-2xl px-6 py-3 mt-2" onPress={() => setCreateWsModal(true)}>
                    <Text className="text-background font-bold">+ Create Workspace</Text>
                  </TouchableOpacity>
                </View>
              ) : workspaces.map(ws => (
                <TouchableOpacity key={ws.id}
                  className="bg-surface rounded-2xl border border-border p-4 gap-3"
                  onPress={() => router.push({ pathname: "/workspace-library", params: { id: ws.id, name: ws.name } } as any)}
                  activeOpacity={0.8}>
                  <View className="flex-row items-start justify-between">
                    <View className="flex-1 gap-1">
                      <Text className="text-base font-bold text-foreground">🏢 {ws.name}</Text>
                      {ws.description ? <Text className="text-sm text-muted" numberOfLines={2}>{ws.description}</Text> : null}
                    </View>
                    {ws.createdBy === user?.uid && (
                      <View className="bg-primary/20 rounded-lg px-2 py-1 ml-2">
                        <Text className="text-xs font-bold text-primary">Owner</Text>
                      </View>
                    )}
                  </View>
                  <View className="flex-row items-center justify-between">
                    <TouchableOpacity
                      onPress={e => {
                        e.stopPropagation();
                        setMemberSheetTitle(ws.name);
                        setMemberSheetList(ws.members);
                        setMemberSheet(true);
                      }}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Text className="text-xs text-muted">👥 {memberLabel(ws.members)} <Text className="text-primary">· view</Text></Text>
                    </TouchableOpacity>
                    <Text className="text-xs text-primary font-semibold">Open Library →</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </>
          )}

          {/* ── GROUPS ── */}
          {tab === "groups" && (
            <>
              <Text className="text-xs text-muted mb-1">
                Groups are chat rooms — members are notified on new messages.
              </Text>
              {groups.length === 0 ? (
                <View className="items-center py-16 gap-3">
                  <Text className="text-5xl">💬</Text>
                  <Text className="text-lg font-bold text-foreground">No Groups Yet</Text>
                  <Text className="text-sm text-muted text-center">Create a group or join one with an ID.</Text>
                  <TouchableOpacity className="bg-primary rounded-2xl px-6 py-3 mt-2" onPress={() => setCreateGrpModal(true)}>
                    <Text className="text-background font-bold">+ Create Group</Text>
                  </TouchableOpacity>
                </View>
              ) : groups.map(g => (
                <TouchableOpacity key={g.id}
                  className="bg-surface rounded-2xl border border-border p-4 gap-3"
                  onPress={() => openChat(g)}
                  activeOpacity={0.8}>
                  <View className="flex-row items-start justify-between">
                    <View className="flex-1 gap-1">
                      <Text className="text-base font-bold text-foreground">💬 {g.name}</Text>
                      {(g as any).lastMessage ? (
                        <Text className="text-sm text-muted" numberOfLines={1}>{(g as any).lastMessage}</Text>
                      ) : (
                        <Text className="text-sm text-muted italic">No messages yet</Text>
                      )}
                    </View>
                    <View className="items-end gap-1">
                      {(g as any).lastMessageTime && (
                        <Text className="text-xs text-muted">{fmtTime((g as any).lastMessageTime)}</Text>
                      )}
                      {g.createdBy === user?.uid && (
                        <View className="bg-primary/20 rounded-lg px-2 py-1">
                          <Text className="text-xs font-bold text-primary">Owner</Text>
                        </View>
                      )}
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={e => {
                      e.stopPropagation();
                      setMemberSheetTitle(g.name);
                      setMemberSheetList(g.members);
                      setMemberSheet(true);
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text className="text-xs text-muted">👥 {memberLabel(g.members)} <Text className="text-primary">· view</Text></Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
            </>
          )}
        </ScrollView>
      )}

      {/* ── CREATE WORKSPACE MODAL ── */}
      <Modal visible={createWsModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView className="flex-1 bg-background">
          <View className="flex-row items-center justify-between px-4 py-4 border-b border-border">
            <TouchableOpacity onPress={() => setCreateWsModal(false)}>
              <Text className="text-primary font-semibold text-base">Cancel</Text>
            </TouchableOpacity>
            <Text className="text-base font-bold text-foreground">New Workspace</Text>
            <TouchableOpacity onPress={handleCreateWorkspace} disabled={busy}>
              <Text className="text-primary font-bold text-base">{busy ? "…" : "Create"}</Text>
            </TouchableOpacity>
          </View>
          <ScrollView className="p-4" contentContainerStyle={{ gap: 16 }}>
            <Text className="text-sm text-muted leading-5">A workspace is a private library — members upload documents only visible to the group.</Text>
            <View className="gap-2">
              <Text className="text-sm font-semibold text-muted">Name *</Text>
              <TextInput className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground text-base"
                placeholder="e.g. Physics Study Group" placeholderTextColor="#475569"
                value={wsName} onChangeText={setWsName} />
            </View>
            <View className="gap-2">
              <Text className="text-sm font-semibold text-muted">Description</Text>
              <TextInput className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground text-base"
                placeholder="What is this workspace for?" placeholderTextColor="#475569"
                value={wsDesc} onChangeText={setWsDesc} multiline style={{ minHeight: 80, textAlignVertical: "top" }} />
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ── CREATE GROUP MODAL ── */}
      <Modal visible={createGrpModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView className="flex-1 bg-background">
          <View className="flex-row items-center justify-between px-4 py-4 border-b border-border">
            <TouchableOpacity onPress={() => setCreateGrpModal(false)}>
              <Text className="text-primary font-semibold text-base">Cancel</Text>
            </TouchableOpacity>
            <Text className="text-base font-bold text-foreground">New Group</Text>
            <TouchableOpacity onPress={handleCreateGroup} disabled={busy}>
              <Text className="text-primary font-bold text-base">{busy ? "…" : "Create"}</Text>
            </TouchableOpacity>
          </View>
          <ScrollView className="p-4" contentContainerStyle={{ gap: 16 }}>
            <Text className="text-sm text-muted leading-5">A group is a chat room — members get notified on new messages.</Text>
            <View className="gap-2">
              <Text className="text-sm font-semibold text-muted">Name *</Text>
              <TextInput className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground text-base"
                placeholder="e.g. Maths Doubts" placeholderTextColor="#475569"
                value={grpName} onChangeText={setGrpName} />
            </View>
            <View className="gap-2">
              <Text className="text-sm font-semibold text-muted">Description</Text>
              <TextInput className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground text-base"
                placeholder="What is this group for?" placeholderTextColor="#475569"
                value={grpDesc} onChangeText={setGrpDesc} multiline style={{ minHeight: 80, textAlignVertical: "top" }} />
            </View>
            {workspaces.length > 0 && (
              <View className="gap-2">
                <Text className="text-sm font-semibold text-muted">Link to Workspace (optional)</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View className="flex-row gap-2">
                    <TouchableOpacity
                      className={`px-4 py-2 rounded-xl border ${grpWsId === "" ? "bg-primary border-primary" : "bg-surface border-border"}`}
                      onPress={() => setGrpWsId("")}>
                      <Text className={`text-sm font-semibold ${grpWsId === "" ? "text-background" : "text-muted"}`}>None</Text>
                    </TouchableOpacity>
                    {workspaces.map(ws => (
                      <TouchableOpacity key={ws.id}
                        className={`px-4 py-2 rounded-xl border ${grpWsId === ws.id ? "bg-primary border-primary" : "bg-surface border-border"}`}
                        onPress={() => setGrpWsId(ws.id)}>
                        <Text className={`text-sm font-semibold ${grpWsId === ws.id ? "text-background" : "text-muted"}`}>{ws.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ── JOIN MODAL ── */}
      <Modal visible={joinWsModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView className="flex-1 bg-background">
          <View className="flex-row items-center justify-between px-4 py-4 border-b border-border">
            <TouchableOpacity onPress={() => setJoinWsModal(false)}>
              <Text className="text-primary font-semibold text-base">Cancel</Text>
            </TouchableOpacity>
            <Text className="text-base font-bold text-foreground">Join</Text>
            <TouchableOpacity onPress={handleJoin} disabled={busy}>
              <Text className="text-primary font-bold text-base">{busy ? "…" : "Join"}</Text>
            </TouchableOpacity>
          </View>
          <View className="p-4 gap-4">
            <View className="flex-row gap-2">
              {(["workspace", "group"] as const).map(t => (
                <TouchableOpacity key={t}
                  className={`flex-1 py-3 rounded-xl items-center border ${joinType === t ? "bg-primary border-primary" : "bg-surface border-border"}`}
                  onPress={() => setJoinType(t)}>
                  <Text className={`text-sm font-bold ${joinType === t ? "text-background" : "text-muted"}`}>
                    {t === "workspace" ? "🏢 Workspace" : "💬 Group"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text className="text-sm text-muted text-center">Paste the {joinType} ID shared by the owner.</Text>
            <TextInput
              className="bg-surface border border-border rounded-xl px-4 py-4 text-foreground text-base text-center"
              placeholder="Paste ID here..." placeholderTextColor="#475569"
              value={joinId} onChangeText={setJoinId}
              autoCapitalize="none" autoCorrect={false} />
          </View>
        </SafeAreaView>
      </Modal>

      {/* ── CHAT MODAL ── */}
      <Modal visible={chatModal} animationType="slide">
        <SafeAreaView style={{ flex: 1, backgroundColor: "#0F172A" }}>
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, backgroundColor: "#1E293B", borderBottomWidth: 1, borderBottomColor: "#334155", gap: 12 }}>
            <TouchableOpacity onPress={closeChat}>
              <Text style={{ fontSize: 22, color: "#94A3B8" }}>←</Text>
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#F8FAFC" }}>💬 {activeGroup?.name}</Text>
              <Text style={{ fontSize: 12, color: "#64748B" }} numberOfLines={1}>
                {activeGroup ? memberLabel(activeGroup.members) : ""}
              </Text>
            </View>
          </View>

          <ScrollView
            ref={chatScrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 8 }}
            onContentSizeChange={() => chatScrollRef.current?.scrollToEnd({ animated: false })}>
            {messages.length === 0 && (
              <View style={{ alignItems: "center", paddingVertical: 48, gap: 8 }}>
                <Text style={{ fontSize: 40 }}>💬</Text>
                <Text style={{ color: "#475569", fontSize: 14 }}>No messages yet. Say hi!</Text>
              </View>
            )}
            {messages.map((msg: any) => {
              const isMe = msg.senderId === user?.uid;
              return (
                <View key={msg.id} style={{ alignItems: isMe ? "flex-end" : "flex-start", marginBottom: 4 }}>
                  {!isMe && (
                    <Text style={{ fontSize: 11, color: "#6366F1", fontWeight: "600", marginBottom: 3, marginLeft: 4 }}>
                      {msg.senderName}
                    </Text>
                  )}
                  <View style={{
                    maxWidth: "78%",
                    backgroundColor: isMe ? "#6366F1" : "#1E293B",
                    borderRadius: 18,
                    borderBottomRightRadius: isMe ? 4 : 18,
                    borderBottomLeftRadius: isMe ? 18 : 4,
                    paddingHorizontal: 14, paddingVertical: 10,
                    borderWidth: isMe ? 0 : 1, borderColor: "#334155",
                  }}>
                    <Text style={{ fontSize: 15, color: "#F8FAFC", lineHeight: 22 }}>{msg.text}</Text>
                    <Text style={{ fontSize: 10, color: isMe ? "#A5B4FC" : "#475569", marginTop: 3, textAlign: "right" }}>
                      {fmtTime(msg.timestamp)}
                    </Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>

          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"}>
            <View style={{ flexDirection: "row", alignItems: "flex-end", padding: 12, backgroundColor: "#1E293B", borderTopWidth: 1, borderTopColor: "#334155", gap: 10 }}>
              <TextInput
                style={{ flex: 1, backgroundColor: "#0F172A", borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12, color: "#F8FAFC", fontSize: 15, maxHeight: 120, borderWidth: 1, borderColor: "#334155" }}
                placeholder="Type a message..." placeholderTextColor="#475569"
                value={msgText} onChangeText={setMsgText}
                multiline blurOnSubmit={false} />
              <TouchableOpacity
                style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: msgText.trim() ? "#6366F1" : "#334155", alignItems: "center", justifyContent: "center" }}
                onPress={sendMessage} disabled={sending || !msgText.trim()}>
                {sending
                  ? <ActivityIndicator color="#FFF" size="small" />
                  : <Text style={{ fontSize: 20 }}>➤</Text>
                }
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>


      {/* ── MEMBER BOTTOM SHEET ── */}
      <Modal visible={memberSheet} transparent animationType="slide">
        <TouchableOpacity
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)" }}
          activeOpacity={1}
          onPress={() => setMemberSheet(false)} />
        <View style={{
          position: "absolute", bottom: 0, left: 0, right: 0,
          backgroundColor: "#1E293B",
          borderTopLeftRadius: 24, borderTopRightRadius: 24,
          paddingBottom: 32, maxHeight: "70%",
        }}>
          {/* Handle */}
          <View style={{ alignItems: "center", paddingTop: 12, paddingBottom: 4 }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: "#334155" }} />
          </View>
          {/* Title */}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#334155" }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#F8FAFC" }}>{memberSheetTitle}</Text>
            <Text style={{ fontSize: 12, color: "#475569" }}>{memberSheetList.length} member{memberSheetList.length !== 1 ? "s" : ""}</Text>
          </View>
          {/* List */}
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, gap: 2 }}>
            {memberSheetList.map((uid, i) => {
              const isMe = uid === user?.uid;
              const name = isMe ? (userProfile?.name || user?.displayName || "You") : (nameCache[uid] || "Member");
              const initials = name.slice(0, 2).toUpperCase();
              return (
                <View key={uid} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderBottomWidth: i < memberSheetList.length - 1 ? 1 : 0, borderBottomColor: "#0F172A" }}>
                  <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: isMe ? "#4338CA" : "#334155", alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFF" }}>{initials}</Text>
                  </View>
                  <Text style={{ fontSize: 14, color: "#F8FAFC", fontWeight: isMe ? "700" : "400", flex: 1 }}>{name}</Text>
                  {isMe && (
                    <View style={{ backgroundColor: "#312E81", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
                      <Text style={{ fontSize: 10, color: "#A5B4FC", fontWeight: "700" }}>You</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </Modal>

    </ScreenContainer>
  );
}
