import {
  View, Text, FlatList, TextInput, KeyboardAvoidingView,
  Platform, Modal, Alert, ActivityIndicator, ScrollView, Pressable
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useState, useEffect, useRef } from "react";
import { useAuthContext } from "@/lib/auth-context";
import {
  getAllGroups, getUserGroups, createGroup, joinGroup, leaveGroup, deleteGroup,
  sendMessage, subscribeToMessages, formatTimeAgo,
  type Group, type Message,
  hashPassword, verifyPassword,
} from "@/lib/firestore-service";

type Tab = "discover" | "mygroups";
const subjectEmoji: Record<string, string> = { Physics: "⚛️", Chemistry: "🧪", Mathematics: "📐", Biology: "🧬", "Computer Science": "💻", English: "📚" };
const subjectColor: Record<string, string> = { Physics: "#3b82f6", Chemistry: "#10b981", Mathematics: "#f59e0b", Biology: "#84cc16", "Computer Science": "#8b5cf6", English: "#ec4899" };
const SUBJECTS = Object.keys(subjectEmoji);

export default function StudentCornerScreen() {
  const { user } = useAuthContext();
  const [activeTab, setActiveTab] = useState<Tab>("discover");
  const [allGroups, setAllGroups] = useState<Group[]>([]);
  const [myGroups, setMyGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageText, setMessageText] = useState("");
  const [sending, setSending] = useState(false);
  // Create group
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [newGroupSubject, setNewGroupSubject] = useState("Mathematics");
  const [newGroupPassword, setNewGroupPassword] = useState("");
  const [newGroupPasswordEnabled, setNewGroupPasswordEnabled] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [creating, setCreating] = useState(false);
  // Join password modal
  const [showJoinPasswordModal, setShowJoinPasswordModal] = useState(false);
  const [joinPasswordInput, setJoinPasswordInput] = useState("");
  const [joinPasswordGroup, setJoinPasswordGroup] = useState<Group | null>(null);
  const [joinPasswordError, setJoinPasswordError] = useState("");
  const [showJoinPasswordText, setShowJoinPasswordText] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  const refreshGroups = async () => {
    try {
      const [all, mine] = await Promise.all([
        Promise.race([getAllGroups(), new Promise<any[]>(r => setTimeout(() => r([]), 8000))]),
        user
          ? Promise.race([getUserGroups(user.uid), new Promise<any[]>(r => setTimeout(() => r([]), 8000))])
          : Promise.resolve([]),
      ]);
      setAllGroups(all);
      setMyGroups(mine);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { refreshGroups(); }, [user]);

  useEffect(() => {
    if (!selectedGroup) return;
    const unsub = subscribeToMessages(selectedGroup.id, (msgs) => {
      setMessages(msgs);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 150);
    });
    return unsub;
  }, [selectedGroup?.id]);

  const handleJoinGroup = async (group: Group) => {
    if (!user) return;
    const isMember = group.members?.includes(user.uid);
    if (isMember) { setSelectedGroup(group); return; }

    // Password protected group
    if (group.isPasswordProtected) {
      setJoinPasswordGroup(group);
      setJoinPasswordInput("");
      setJoinPasswordError("");
      setShowJoinPasswordModal(true);
      return;
    }
    await doJoinGroup(group);
  };

  const doJoinGroup = async (group: Group) => {
    try {
      await joinGroup(group.id, user!.uid, user!.displayName || "Student");
      await refreshGroups();
      setSelectedGroup(group);
    } catch (_) { Alert.alert("Error", "Could not join group."); }
  };

  const handleJoinPasswordSubmit = async () => {
    if (!joinPasswordGroup) return;
    if (await verifyPassword(joinPasswordInput.trim(), joinPasswordGroup.passwordHash || "")) {
      setShowJoinPasswordModal(false);
      setJoinPasswordInput("");
      await doJoinGroup(joinPasswordGroup);
    } else {
      setJoinPasswordError("❌ Wrong password. Try again.");
    }
  };

  const handleLeaveGroup = (group: Group) => {
    Alert.alert("Leave Group", `Leave "${group.name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Leave", style: "destructive", onPress: async () => {
          await leaveGroup(group.id, user!.uid, user!.displayName || "Student");
          setSelectedGroup(null);
          await refreshGroups();
        }
      }
    ]);
  };

  const handleDeleteGroup = (group: Group) => {
    Alert.alert("Delete Group", `Delete "${group.name}" permanently? All messages will be lost.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete", style: "destructive", onPress: async () => {
          try {
            await deleteGroup(group.id, user!.uid);
            setSelectedGroup(null);
            await refreshGroups();
            Alert.alert("Deleted", "Group removed successfully.");
          } catch (_) { Alert.alert("Error", "Could not delete group."); }
        }
      }
    ]);
  };

  const handleSend = async () => {
    if (!messageText.trim() || !selectedGroup || !user || sending) return;
    const text = messageText.trim();
    setMessageText("");
    setSending(true);
    try {
      await sendMessage(selectedGroup.id, {
        groupId: selectedGroup.id,
        senderId: user.uid,
        senderName: user.displayName || "Student",
        text, type: "text",
      });
    } catch (_) {
      Alert.alert("Error", "Failed to send.");
      setMessageText(text);
    } finally { setSending(false); }
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim() || !user || creating) return;
    if (newGroupPasswordEnabled && newGroupPassword.trim().length < 4) {
      Alert.alert("Weak Password", "Group password must be at least 4 characters."); return;
    }
    setCreating(true);
    try {
      await createGroup({
        name: newGroupName.trim(),
        description: newGroupDesc.trim() || `Study group for ${newGroupSubject}`,
        subject: newGroupSubject,
        createdBy: user.uid,
        createdByName: user.displayName || "Student",
        members: [user.uid],
        memberNames: [user.displayName || "Student"],
        memberCount: 1,
        isPublic: true,
        isPasswordProtected: newGroupPasswordEnabled,
        passwordHash: newGroupPasswordEnabled ? await hashPassword(newGroupPassword.trim()) : undefined,
        lastMessage: "",
      });
      const name = newGroupName.trim();
      setNewGroupName(""); setNewGroupDesc(""); setNewGroupPassword(""); setNewGroupPasswordEnabled(false);
      setShowCreateModal(false);
      await refreshGroups();
      Alert.alert("Created! 🎉", `"${name}" is ready!`);
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Could not create group.");
    } finally { setCreating(false); }
  };

  const isMyGroup = (g: Group) => user ? g.members?.includes(user.uid) : false;
  const isOwner = (g: Group) => user?.uid === g.createdBy;

  // ── Chat View ────────────────────────────────────────────────────────────────
  if (selectedGroup) {
    const color = subjectColor[selectedGroup.subject] || "#6366f1";
    const amOwner = isOwner(selectedGroup);
    return (
      <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderBottomWidth: 1, borderBottomColor: "#1e293b" }}>
            <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 20, padding: 10 })} onPress={() => { setSelectedGroup(null); refreshGroups(); }}>
              <Text style={{ color: "#94a3b8", fontSize: 16 }}>←</Text>
            </Pressable>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color + "22", alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 20 }}>{subjectEmoji[selectedGroup.subject] || "📚"}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={{ fontSize: 15, fontWeight: "700", color: "#f1f5f9" }} numberOfLines={1}>{selectedGroup.name}</Text>
                {selectedGroup.isPasswordProtected && <Text style={{ fontSize: 12 }}>🔐</Text>}
              </View>
              <Text style={{ fontSize: 12, color: "#64748b" }}>{selectedGroup.memberCount} members</Text>
            </View>
            {amOwner ? (
              <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#450a0a" : "#7f1d1d22", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7, borderWidth: 1, borderColor: "#7f1d1d44" })} onPress={() => handleDeleteGroup(selectedGroup)}>
                <Text style={{ color: "#ef4444", fontSize: 12, fontWeight: "700" }}>🗑 Delete</Text>
              </Pressable>
            ) : (
              <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#450a0a" : "#7f1d1d22", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 })} onPress={() => handleLeaveGroup(selectedGroup)}>
                <Text style={{ color: "#ef4444", fontSize: 12, fontWeight: "600" }}>Leave</Text>
              </Pressable>
            )}
          </View>

          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 16, paddingBottom: 8 }}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
            ListEmptyComponent={
              <View style={{ alignItems: "center", paddingVertical: 60 }}>
                <Text style={{ fontSize: 40 }}>💬</Text>
                <Text style={{ color: "#64748b", marginTop: 12, fontSize: 16 }}>No messages yet</Text>
                <Text style={{ color: "#475569", marginTop: 4 }}>Start the conversation!</Text>
              </View>
            }
            renderItem={({ item }) => {
              const isMe = item.senderId === user?.uid;
              return (
                <View style={{ alignItems: isMe ? "flex-end" : "flex-start", marginBottom: 8 }}>
                  {!isMe && <Text style={{ fontSize: 11, color: "#64748b", marginBottom: 3, marginLeft: 4 }}>{item.senderName}</Text>}
                  <View style={{ maxWidth: "80%", backgroundColor: isMe ? "#6366f1" : "#1e293b", borderRadius: 18, borderBottomRightRadius: isMe ? 4 : 18, borderBottomLeftRadius: isMe ? 18 : 4, paddingHorizontal: 14, paddingVertical: 10 }}>
                    <Text style={{ fontSize: 15, color: "#fff", lineHeight: 21 }}>{item.text}</Text>
                    <Text style={{ fontSize: 10, color: isMe ? "#c7d2fe" : "#475569", marginTop: 3, textAlign: isMe ? "right" : "left" }}>{formatTimeAgo(item.timestamp)}</Text>
                  </View>
                </View>
              );
            }}
          />

          <View style={{ flexDirection: "row", gap: 10, padding: 12, borderTopWidth: 1, borderTopColor: "#1e293b", alignItems: "flex-end" }}>
            <TextInput
              style={{ flex: 1, backgroundColor: "#1e293b", borderRadius: 24, paddingHorizontal: 18, paddingVertical: 12, color: "#f1f5f9", fontSize: 15, maxHeight: 100, borderWidth: 1, borderColor: "#334155" }}
              placeholder="Type a message..."
              placeholderTextColor="#475569"
              value={messageText}
              onChangeText={setMessageText}
              multiline
            />
            <Pressable
              style={({ pressed }) => ({ backgroundColor: messageText.trim() ? (pressed ? "#4f46e5" : "#6366f1") : "#1e293b", borderRadius: 24, width: 48, height: 48, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: messageText.trim() ? "#6366f1" : "#334155" })}
              onPress={handleSend}
              disabled={!messageText.trim() || sending}
            >
              <Text style={{ fontSize: 18, color: "#fff" }}>{sending ? "…" : "➤"}</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </ScreenContainer>
    );
  }

  // ── Groups List ──────────────────────────────────────────────────────────────
  return (
    <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
      <View style={{ flex: 1 }}>
        <View style={{ padding: 20, paddingBottom: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View>
              <Text style={{ fontSize: 26, fontWeight: "800", color: "#f1f5f9" }}>Student Corner</Text>
              <Text style={{ fontSize: 14, color: "#64748b", marginTop: 2 }}>Study groups & real-time chat</Text>
            </View>
            <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#4f46e5" : "#6366f1", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 })} onPress={() => setShowCreateModal(true)}>
              <Text style={{ color: "#fff", fontWeight: "700", fontSize: 14 }}>+ Create</Text>
            </Pressable>
          </View>
        </View>

        <View style={{ flexDirection: "row", marginHorizontal: 20, marginBottom: 16, backgroundColor: "#1e293b", borderRadius: 12, padding: 4 }}>
          {[{ key: "discover", label: "🌐 Discover" }, { key: "mygroups", label: `📌 My Groups (${myGroups.length})` }].map((tab) => (
            <Pressable key={tab.key} style={{ flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: "center", backgroundColor: activeTab === tab.key ? "#6366f1" : "transparent" }} onPress={() => setActiveTab(tab.key as Tab)}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: activeTab === tab.key ? "#fff" : "#64748b" }}>{tab.label}</Text>
            </Pressable>
          ))}
        </View>

        {loading ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><ActivityIndicator size="large" color="#6366f1" /></View>
        ) : (
          <FlatList
            data={activeTab === "discover" ? allGroups : myGroups}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const color = subjectColor[item.subject] || "#6366f1";
              const isMember = isMyGroup(item);
              const amCreator = isOwner(item);
              return (
                <Pressable
                  style={({ pressed }) => ({ backgroundColor: pressed ? "#263548" : "#1e293b", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: isMember ? color + "55" : "#334155" })}
                  onPress={() => handleJoinGroup(item)}
                >
                  <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                    <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: color + "22", alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ fontSize: 26 }}>{subjectEmoji[item.subject] || "📚"}</Text>
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <Text style={{ fontSize: 15, fontWeight: "700", color: "#f1f5f9", flex: 1 }} numberOfLines={1}>{item.name}</Text>
                        {item.isPasswordProtected && <Text style={{ fontSize: 13 }}>🔐</Text>}
                        {isMember && <View style={{ backgroundColor: color + "22", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}><Text style={{ fontSize: 11, fontWeight: "600", color }}>Joined</Text></View>}
                        {amCreator && <View style={{ backgroundColor: "#6366f122", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}><Text style={{ fontSize: 11, fontWeight: "600", color: "#6366f1" }}>Admin</Text></View>}
                      </View>
                      <Text style={{ fontSize: 13, color: "#64748b" }} numberOfLines={2}>{item.description}</Text>
                      <View style={{ flexDirection: "row", gap: 12, marginTop: 4 }}>
                        <Text style={{ fontSize: 12, color: "#475569" }}>👥 {item.memberCount}</Text>
                        {item.lastMessage ? <Text style={{ fontSize: 12, color: "#475569", flex: 1 }} numberOfLines={1}>💬 {item.lastMessage}</Text> : null}
                      </View>
                    </View>
                  </View>
                  <View style={{ backgroundColor: isMember ? color : "#6366f1", borderRadius: 10, paddingVertical: 10, alignItems: "center", marginTop: 12 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: "#fff" }}>
                      {isMember ? "💬 Open Chat" : item.isPasswordProtected ? "🔐 Join with Password" : "➕ Join Group"}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <View style={{ alignItems: "center", paddingVertical: 48 }}>
                <Text style={{ fontSize: 40 }}>{activeTab === "mygroups" ? "👥" : "🔍"}</Text>
                <Text style={{ color: "#64748b", marginTop: 12, fontSize: 16 }}>{activeTab === "mygroups" ? "No groups joined yet" : "No groups yet"}</Text>
              </View>
            }
          />
        )}
      </View>

      {/* ── Create Group Modal ── */}
      <Modal visible={showCreateModal} animationType="slide" presentationStyle="pageSheet">
        <View style={{ flex: 1, backgroundColor: "#0f172a", padding: 24 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
            <Text style={{ fontSize: 22, fontWeight: "800", color: "#f1f5f9" }}>Create Study Group</Text>
            <Pressable onPress={() => { setShowCreateModal(false); setNewGroupName(""); setNewGroupDesc(""); setNewGroupPassword(""); setNewGroupPasswordEnabled(false); }}>
              <Text style={{ color: "#64748b", fontSize: 16 }}>Cancel</Text>
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={{ gap: 20 }}>
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 14, fontWeight: "600", color: "#94a3b8" }}>Group Name *</Text>
                <TextInput style={{ backgroundColor: "#1e293b", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, color: "#f1f5f9", fontSize: 15, borderWidth: 1, borderColor: "#334155" }} placeholder="e.g. JEE Physics Warriors" placeholderTextColor="#475569" value={newGroupName} onChangeText={setNewGroupName} />
              </View>
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 14, fontWeight: "600", color: "#94a3b8" }}>Description</Text>
                <TextInput style={{ backgroundColor: "#1e293b", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, color: "#f1f5f9", fontSize: 15, height: 80, borderWidth: 1, borderColor: "#334155" }} placeholder="What's this group about?" placeholderTextColor="#475569" value={newGroupDesc} onChangeText={setNewGroupDesc} multiline textAlignVertical="top" />
              </View>
              <View style={{ gap: 10 }}>
                <Text style={{ fontSize: 14, fontWeight: "600", color: "#94a3b8" }}>Subject</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {SUBJECTS.map((subject) => {
                    const color = subjectColor[subject] || "#6366f1";
                    const isSel = newGroupSubject === subject;
                    return (
                      <Pressable key={subject} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, backgroundColor: isSel ? color + "22" : "#1e293b", borderWidth: 1, borderColor: isSel ? color : "#334155" }} onPress={() => setNewGroupSubject(subject)}>
                        <Text style={{ fontSize: 13, fontWeight: "600", color: isSel ? color : "#64748b" }}>{subjectEmoji[subject]} {subject}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 🔐 Group Password */}
              <View style={{ backgroundColor: "#1e293b", borderRadius: 16, padding: 16, gap: 14, borderWidth: 1, borderColor: newGroupPasswordEnabled ? "#f59e0b55" : "#334155" }}>
                <Pressable style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }} onPress={() => { setNewGroupPasswordEnabled(!newGroupPasswordEnabled); setNewGroupPassword(""); }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <Text style={{ fontSize: 22 }}>🔐</Text>
                    <View>
                      <Text style={{ fontSize: 15, fontWeight: "700", color: "#f1f5f9" }}>Password Protection</Text>
                      <Text style={{ fontSize: 12, color: "#64748b" }}>Require password to join</Text>
                    </View>
                  </View>
                  <View style={{ width: 48, height: 28, borderRadius: 14, backgroundColor: newGroupPasswordEnabled ? "#f59e0b" : "#334155", justifyContent: "center", paddingHorizontal: 3 }}>
                    <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: "#fff", alignSelf: newGroupPasswordEnabled ? "flex-end" : "flex-start" }} />
                  </View>
                </Pressable>
                {newGroupPasswordEnabled && (
                  <View style={{ gap: 8 }}>
                    <Text style={{ fontSize: 13, color: "#94a3b8", fontWeight: "600" }}>Set Join Password</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#0f172a", borderRadius: 12, borderWidth: 1, borderColor: "#f59e0b55", paddingHorizontal: 14 }}>
                      <TextInput
                        style={{ flex: 1, color: "#f1f5f9", paddingVertical: 12, fontSize: 15 }}
                        placeholder="Enter password (min 4 chars)"
                        placeholderTextColor="#475569"
                        value={newGroupPassword}
                        onChangeText={setNewGroupPassword}
                        secureTextEntry={!showNewPassword}
                      />
                      <Pressable onPress={() => setShowNewPassword(!showNewPassword)}>
                        <Text style={{ fontSize: 18 }}>{showNewPassword ? "🙈" : "👁️"}</Text>
                      </Pressable>
                    </View>
                    <Text style={{ fontSize: 12, color: "#f59e0b" }}>⚠️ Share this password with your group members</Text>
                  </View>
                )}
              </View>

              <Pressable
                style={({ pressed }) => ({ backgroundColor: newGroupName.trim() && !creating ? (pressed ? "#4f46e5" : "#6366f1") : "#334155", borderRadius: 14, paddingVertical: 16, alignItems: "center", marginTop: 4 })}
                onPress={handleCreateGroup}
                disabled={!newGroupName.trim() || creating}
              >
                {creating ? <ActivityIndicator color="#fff" /> : <Text style={{ fontSize: 16, fontWeight: "700", color: "#fff" }}>Create Group 🚀</Text>}
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* ── Join Password Modal ── */}
      <Modal visible={showJoinPasswordModal} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: "#00000099", alignItems: "center", justifyContent: "center", padding: 32 }}>
          <View style={{ backgroundColor: "#1e293b", borderRadius: 24, padding: 28, width: "100%", gap: 16, borderWidth: 1, borderColor: "#f59e0b44" }}>
            <Text style={{ fontSize: 32, textAlign: "center" }}>🔐</Text>
            <Text style={{ fontSize: 20, fontWeight: "800", color: "#f1f5f9", textAlign: "center" }}>Password Required</Text>
            <Text style={{ fontSize: 14, color: "#64748b", textAlign: "center" }}>"{joinPasswordGroup?.name}" is password protected. Enter the password to join.</Text>
            <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#0f172a", borderRadius: 12, borderWidth: 1, borderColor: joinPasswordError ? "#ef4444" : "#334155", paddingHorizontal: 14 }}>
              <TextInput
                style={{ flex: 1, color: "#f1f5f9", paddingVertical: 14, fontSize: 15 }}
                placeholder="Enter password..."
                placeholderTextColor="#475569"
                value={joinPasswordInput}
                onChangeText={(t) => { setJoinPasswordInput(t); setJoinPasswordError(""); }}
                secureTextEntry={!showJoinPasswordText}
                autoFocus
              />
              <Pressable onPress={() => setShowJoinPasswordText(!showJoinPasswordText)}>
                <Text style={{ fontSize: 18 }}>{showJoinPasswordText ? "🙈" : "👁️"}</Text>
              </Pressable>
            </View>
            {joinPasswordError ? <Text style={{ color: "#ef4444", fontSize: 13, textAlign: "center" }}>{joinPasswordError}</Text> : null}
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Pressable style={({ pressed }) => ({ flex: 1, backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 12, paddingVertical: 14, alignItems: "center", borderWidth: 1, borderColor: "#334155" })} onPress={() => { setShowJoinPasswordModal(false); setJoinPasswordInput(""); setJoinPasswordError(""); }}>
                <Text style={{ color: "#64748b", fontWeight: "600" }}>Cancel</Text>
              </Pressable>
              <Pressable style={({ pressed }) => ({ flex: 1, backgroundColor: pressed ? "#d97706" : "#f59e0b", borderRadius: 12, paddingVertical: 14, alignItems: "center" })} onPress={handleJoinPasswordSubmit} disabled={!joinPasswordInput.trim()}>
                <Text style={{ color: "#000", fontWeight: "700" }}>Join 🔓</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}
