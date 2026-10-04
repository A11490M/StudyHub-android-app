import {
  View, Text, ScrollView, TouchableOpacity, ActivityIndicator,
  TextInput, Modal, Alert
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { SafeAreaView } from "react-native-safe-area-context";
import { useState, useEffect, useCallback } from "react";
import { useAuthContext } from "@/lib/auth-context";
import {
  getUserChats, getUserWorkspaces, getUserGroups,
  createWorkspace, createGroup, getWorkspaces, getWorkspaceGroups,
  joinWorkspace, joinGroup,
  type Chat, type Workspace, type Group
} from "@/lib/firestore-service";

type Tab = "chat" | "workspaces" | "groups";

export default function StudentCornerScreen() {
  const { user } = useAuthContext();
  const [activeTab, setActiveTab] = useState<Tab>("chat");
  const [chats, setChats] = useState<Chat[]>([]);
  const [myWorkspaces, setMyWorkspaces] = useState<Workspace[]>([]);
  const [myGroups, setMyGroups] = useState<Group[]>([]);
  const [allWorkspaces, setAllWorkspaces] = useState<Workspace[]>([]);
  const [allGroups, setAllGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);

  // Create workspace modal
  const [wsModal, setWsModal] = useState(false);
  const [wsName, setWsName] = useState("");
  const [wsDesc, setWsDesc] = useState("");
  const [wsPassword, setWsPassword] = useState("");
  const [wsPrivate, setWsPrivate] = useState(false);
  const [wsSaving, setWsSaving] = useState(false);

  // Create group modal
  const [grpModal, setGrpModal] = useState(false);
  const [grpName, setGrpName] = useState("");
  const [grpDesc, setGrpDesc] = useState("");
  const [grpWorkspace, setGrpWorkspace] = useState("");
  const [grpPassword, setGrpPassword] = useState("");
  const [grpPrivate, setGrpPrivate] = useState(false);
  const [grpSaving, setGrpSaving] = useState(false);

  // Join with password modal
  const [joinModal, setJoinModal] = useState(false);
  const [joinTarget, setJoinTarget] = useState<{ type: "workspace" | "group"; item: Workspace | Group } | null>(null);
  const [joinPassword, setJoinPassword] = useState("");
  const [joinLoading, setJoinLoading] = useState(false);

  const isGuest = !user || user.isAnonymous;

  const loadData = useCallback(async () => {
    if (!user?.uid) { setLoading(false); return; }
    try {
      const [chatsData, myWs, myGrps, allWs] = await Promise.all([
        getUserChats(user.uid),
        getUserWorkspaces(user.uid),
        getUserGroups(user.uid),
        getWorkspaces(),
      ]);
      setChats(chatsData);
      setMyWorkspaces(myWs);
      setMyGroups(myGrps);
      setAllWorkspaces(allWs);
      if (allWs.length > 0) {
        const grpArrays = await Promise.all(allWs.slice(0, 10).map(w => getWorkspaceGroups(w.id)));
        setAllGroups(grpArrays.flat());
      }
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, [user]);

  useEffect(() => { loadData(); }, [loadData]);

  const requireLogin = (action: string) => {
    Alert.alert(
      "Login Required",
      `You need to be logged in with Google to ${action}. Guest accounts have view-only access.`,
      [{ text: "OK" }]
    );
  };

  const handleCreateWorkspace = async () => {
    if (isGuest) { requireLogin("create workspaces"); return; }
    if (!wsName.trim()) { Alert.alert("Error", "Please enter a workspace name"); return; }
    if (!user) return;
    setWsSaving(true);
    try {
      await createWorkspace({
        name: wsName.trim(),
        description: wsDesc.trim(),
        createdBy: user.uid,
        createdByName: user.displayName || "Anonymous",
        members: [user.uid],
        memberCount: 1,
        ...(wsPrivate && wsPassword.trim() ? { password: wsPassword.trim(), isPrivate: true } : { isPrivate: false }),
      } as any);
      setWsModal(false); setWsName(""); setWsDesc(""); setWsPassword(""); setWsPrivate(false);
      Alert.alert("✅ Created!", `Workspace "${wsName.trim()}" created`);
      loadData();
    } catch { Alert.alert("Error", "Failed to create workspace"); }
    finally { setWsSaving(false); }
  };

  const handleCreateGroup = async () => {
    if (isGuest) { requireLogin("create groups"); return; }
    if (!grpName.trim()) { Alert.alert("Error", "Please enter a group name"); return; }
    if (!grpWorkspace) { Alert.alert("Error", "Please select a workspace"); return; }
    if (!user) return;
    setGrpSaving(true);
    try {
      await createGroup({
        name: grpName.trim(),
        description: grpDesc.trim(),
        workspaceId: grpWorkspace,
        createdBy: user.uid,
        createdByName: user.displayName || "Anonymous",
        members: [user.uid],
        memberCount: 1,
        ...(grpPrivate && grpPassword.trim() ? { password: grpPassword.trim(), isPrivate: true } : { isPrivate: false }),
      } as any);
      setGrpModal(false); setGrpName(""); setGrpDesc(""); setGrpWorkspace(""); setGrpPassword(""); setGrpPrivate(false);
      Alert.alert("✅ Created!", `Group "${grpName.trim()}" created`);
      loadData();
    } catch { Alert.alert("Error", "Failed to create group"); }
    finally { setGrpSaving(false); }
  };

  const handleJoinWorkspace = async (ws: Workspace) => {
    if (isGuest) { requireLogin("join workspaces"); return; }
    if (!user) return;
    if (myWorkspaces.find(w => w.id === ws.id)) { Alert.alert("Already joined", "You're already in this workspace"); return; }
    const wsAny = ws as any;
    if (wsAny.isPrivate && wsAny.password) {
      setJoinTarget({ type: "workspace", item: ws });
      setJoinPassword("");
      setJoinModal(true);
      return;
    }
    try {
      await joinWorkspace(ws.id, user.uid);
      Alert.alert("✅ Joined!", `You joined "${ws.name}"`);
      loadData();
    } catch { Alert.alert("Error", "Failed to join workspace"); }
  };

  const handleJoinGroup = async (grp: Group) => {
    if (isGuest) { requireLogin("join groups"); return; }
    if (!user) return;
    if (myGroups.find(g => g.id === grp.id)) { Alert.alert("Already joined", "You're already in this group"); return; }
    const grpAny = grp as any;
    if (grpAny.isPrivate && grpAny.password) {
      setJoinTarget({ type: "group", item: grp });
      setJoinPassword("");
      setJoinModal(true);
      return;
    }
    try {
      await joinGroup(grp.id, user.uid);
      Alert.alert("✅ Joined!", `You joined "${grp.name}"`);
      loadData();
    } catch { Alert.alert("Error", "Failed to join group"); }
  };

  const handleJoinWithPassword = async () => {
    if (!joinTarget || !user) return;
    const targetAny = joinTarget.item as any;
    if (targetAny.password && joinPassword.trim() !== targetAny.password) {
      Alert.alert("Wrong Password", "The password you entered is incorrect.");
      return;
    }
    setJoinLoading(true);
    try {
      if (joinTarget.type === "workspace") {
        await joinWorkspace(joinTarget.item.id, user.uid);
        Alert.alert("✅ Joined!", `You joined "${joinTarget.item.name}"`);
      } else {
        await joinGroup(joinTarget.item.id, user.uid);
        Alert.alert("✅ Joined!", `You joined "${joinTarget.item.name}"`);
      }
      setJoinModal(false);
      setJoinTarget(null);
      setJoinPassword("");
      loadData();
    } catch { Alert.alert("Error", "Failed to join. Please try again."); }
    finally { setJoinLoading(false); }
  };

  const TABS: { key: Tab; label: string; icon: string }[] = [
    { key: "chat",       label: "Chats",  icon: "💬" },
    { key: "workspaces", label: "Spaces", icon: "🏢" },
    { key: "groups",     label: "Groups", icon: "👥" },
  ];

  const discoverWorkspaces = allWorkspaces.filter(w => !myWorkspaces.find(m => m.id === w.id));
  const discoverGroups = allGroups.filter(g => !myGroups.find(m => m.id === g.id));

  return (
    <ScreenContainer>
      <View className="flex-1 px-4">
        <View className="pt-4 pb-3">
          <Text className="text-2xl font-bold text-foreground">Student Corner</Text>
          <Text className="text-sm text-muted mt-1">Connect and study with peers</Text>
        </View>

        {/* Guest banner */}
        {isGuest && (
          <View className="bg-warning/10 border border-warning/30 rounded-xl px-4 py-3 mb-3 flex-row items-center gap-2">
            <Text className="text-base">👤</Text>
            <Text className="text-xs text-warning flex-1">Guest mode — log in with Google to create or join groups</Text>
          </View>
        )}

        {/* Tabs */}
        <View className="flex-row gap-2 mb-4 bg-surface rounded-2xl p-1 border border-border">
          {TABS.map((tab) => (
            <TouchableOpacity
              key={tab.key}
              className={`flex-1 py-2 rounded-xl items-center ${activeTab === tab.key ? "bg-primary" : ""}`}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.8}
            >
              <Text className="text-base">{tab.icon}</Text>
              <Text className={`text-xs font-bold mt-0.5 ${activeTab === tab.key ? "text-background" : "text-muted"}`}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {loading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color="#0a7ea4" />
          </View>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>

            {/* CHATS */}
            {activeTab === "chat" && (
              <View className="gap-3">
                {chats.length === 0 ? (
                  <View className="items-center py-16 gap-3">
                    <Text className="text-5xl">💬</Text>
                    <Text className="text-base font-bold text-foreground">No conversations yet</Text>
                    <Text className="text-sm text-muted text-center">Start chatting with peers from groups!</Text>
                  </View>
                ) : chats.map((chat) => (
                  <TouchableOpacity key={chat.id} className="bg-surface rounded-2xl p-4 border border-border" activeOpacity={0.7}>
                    <View className="flex-row items-center gap-3">
                      <View className="w-10 h-10 bg-primary/10 rounded-full items-center justify-center">
                        <Text className="text-lg">💬</Text>
                      </View>
                      <View className="flex-1">
                        <Text className="text-base font-bold text-foreground">{chat.participantNames.join(", ")}</Text>
                        <Text className="text-sm text-muted" numberOfLines={1}>{chat.lastMessage || "No messages yet"}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* WORKSPACES */}
            {activeTab === "workspaces" && (
              <View className="gap-3">
                <TouchableOpacity
                  className="bg-primary rounded-2xl p-4 items-center"
                  onPress={() => isGuest ? requireLogin("create workspaces") : setWsModal(true)}
                  activeOpacity={0.8}
                >
                  <Text className="text-base font-bold text-background">+ Create New Workspace</Text>
                </TouchableOpacity>

                {myWorkspaces.length === 0 && discoverWorkspaces.length === 0 && (
                  <View className="items-center py-12 gap-3">
                    <Text className="text-5xl">🏢</Text>
                    <Text className="text-base font-bold text-foreground">No workspaces yet</Text>
                    <Text className="text-sm text-muted text-center">Create one to collaborate with others</Text>
                  </View>
                )}

                {myWorkspaces.map((ws) => (
                  <View key={ws.id} className="bg-surface rounded-2xl p-4 border border-border">
                    <View className="flex-row items-start gap-3">
                      <View className="w-10 h-10 bg-primary/10 rounded-xl items-center justify-center">
                        <Text className="text-lg">🏢</Text>
                      </View>
                      <View className="flex-1">
                        <View className="flex-row items-center gap-2">
                          <Text className="text-base font-bold text-foreground">{ws.name}</Text>
                          {(ws as any).isPrivate && <Text className="text-xs">🔒</Text>}
                        </View>
                        {!!ws.description && <Text className="text-sm text-muted mt-0.5" numberOfLines={2}>{ws.description}</Text>}
                        <Text className="text-xs text-muted mt-1">👥 {ws.memberCount} members · Joined</Text>
                      </View>
                    </View>
                  </View>
                ))}

                {discoverWorkspaces.length > 0 && (
                  <>
                    <Text className="text-xs font-bold text-muted uppercase tracking-widest mt-2">Discover</Text>
                    {discoverWorkspaces.map((ws) => (
                      <View key={ws.id} className="bg-surface rounded-2xl p-4 border border-border">
                        <View className="flex-row items-start gap-3">
                          <View className="w-10 h-10 bg-border rounded-xl items-center justify-center">
                            <Text className="text-lg">🏢</Text>
                          </View>
                          <View className="flex-1">
                            <View className="flex-row items-center gap-2">
                              <Text className="text-base font-bold text-foreground">{ws.name}</Text>
                              {(ws as any).isPrivate && <Text className="text-xs">🔒</Text>}
                            </View>
                            {!!ws.description && <Text className="text-sm text-muted mt-0.5" numberOfLines={1}>{ws.description}</Text>}
                            <Text className="text-xs text-muted mt-1">👥 {ws.memberCount} members</Text>
                          </View>
                          <TouchableOpacity
                            className="bg-primary/10 px-3 py-1.5 rounded-full border border-primary/20"
                            onPress={() => handleJoinWorkspace(ws)}
                            activeOpacity={0.8}
                          >
                            <Text className="text-xs font-bold text-primary">{(ws as any).isPrivate ? "🔒 Join" : "Join"}</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                  </>
                )}
              </View>
            )}

            {/* GROUPS */}
            {activeTab === "groups" && (
              <View className="gap-3">
                <TouchableOpacity
                  className="bg-primary rounded-2xl p-4 items-center"
                  onPress={() => {
                    if (isGuest) { requireLogin("create groups"); return; }
                    if (allWorkspaces.length === 0) { Alert.alert("No Workspaces", "Please create a workspace first."); return; }
                    setGrpWorkspace(allWorkspaces[0]?.id ?? "");
                    setGrpModal(true);
                  }}
                  activeOpacity={0.8}
                >
                  <Text className="text-base font-bold text-background">+ Create New Group</Text>
                </TouchableOpacity>

                {myGroups.length === 0 && discoverGroups.length === 0 && (
                  <View className="items-center py-12 gap-3">
                    <Text className="text-5xl">👥</Text>
                    <Text className="text-base font-bold text-foreground">No groups yet</Text>
                    <Text className="text-sm text-muted text-center">Join or create a study group!</Text>
                  </View>
                )}

                {myGroups.map((grp) => (
                  <View key={grp.id} className="bg-surface rounded-2xl p-4 border border-border">
                    <View className="flex-row items-start gap-3">
                      <View className="w-10 h-10 bg-success/10 rounded-xl items-center justify-center">
                        <Text className="text-lg">👥</Text>
                      </View>
                      <View className="flex-1">
                        <View className="flex-row items-center gap-2">
                          <Text className="text-base font-bold text-foreground">{grp.name}</Text>
                          {(grp as any).isPrivate && <Text className="text-xs">🔒</Text>}
                        </View>
                        {!!grp.description && <Text className="text-sm text-muted mt-0.5" numberOfLines={2}>{grp.description}</Text>}
                        <Text className="text-xs text-muted mt-1">👤 {grp.memberCount} members · Joined</Text>
                      </View>
                    </View>
                  </View>
                ))}

                {discoverGroups.length > 0 && (
                  <>
                    <Text className="text-xs font-bold text-muted uppercase tracking-widest mt-2">Discover</Text>
                    {discoverGroups.map((grp) => (
                      <View key={grp.id} className="bg-surface rounded-2xl p-4 border border-border">
                        <View className="flex-row items-start gap-3">
                          <View className="w-10 h-10 bg-border rounded-xl items-center justify-center">
                            <Text className="text-lg">👥</Text>
                          </View>
                          <View className="flex-1">
                            <View className="flex-row items-center gap-2">
                              <Text className="text-base font-bold text-foreground">{grp.name}</Text>
                              {(grp as any).isPrivate && <Text className="text-xs">🔒</Text>}
                            </View>
                            {!!grp.description && <Text className="text-sm text-muted mt-0.5" numberOfLines={1}>{grp.description}</Text>}
                            <Text className="text-xs text-muted mt-1">👤 {grp.memberCount} members</Text>
                          </View>
                          <TouchableOpacity
                            className="bg-success/10 px-3 py-1.5 rounded-full border border-success/20"
                            onPress={() => handleJoinGroup(grp)}
                            activeOpacity={0.8}
                          >
                            <Text className="text-xs font-bold text-success">{(grp as any).isPrivate ? "🔒 Join" : "Join"}</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                  </>
                )}
              </View>
            )}
          </ScrollView>
        )}
      </View>

      {/* ── Create Workspace Modal ── */}
      <Modal visible={wsModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView className="flex-1 bg-background">
          <View className="flex-row items-center justify-between px-4 py-4 border-b border-border">
            <TouchableOpacity onPress={() => { setWsModal(false); setWsName(""); setWsDesc(""); setWsPassword(""); setWsPrivate(false); }}>
              <Text className="text-primary text-base font-semibold">Cancel</Text>
            </TouchableOpacity>
            <Text className="text-base font-bold text-foreground">New Workspace</Text>
            <TouchableOpacity onPress={handleCreateWorkspace} disabled={wsSaving}>
              {wsSaving ? <ActivityIndicator size="small" color="#0a7ea4" /> : <Text className="text-primary text-base font-bold">Create</Text>}
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
            <View className="gap-2">
              <Text className="text-sm font-bold text-foreground">Name *</Text>
              <TextInput
                className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
                placeholder="e.g. Engineering Batch 2024"
                placeholderTextColor="#9BA1A6"
                value={wsName} onChangeText={setWsName}
              />
            </View>
            <View className="gap-2">
              <Text className="text-sm font-bold text-foreground">Description</Text>
              <TextInput
                className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
                placeholder="What is this workspace for?"
                placeholderTextColor="#9BA1A6"
                value={wsDesc} onChangeText={setWsDesc}
                multiline style={{ minHeight: 80, textAlignVertical: "top" }}
              />
            </View>

            {/* Privacy toggle */}
            <TouchableOpacity
              className={`flex-row items-center justify-between p-4 rounded-xl border ${wsPrivate ? "bg-primary/10 border-primary/30" : "bg-surface border-border"}`}
              onPress={() => setWsPrivate(!wsPrivate)}
              activeOpacity={0.8}
            >
              <View className="flex-row items-center gap-3">
                <Text className="text-xl">{wsPrivate ? "🔒" : "🌐"}</Text>
                <View>
                  <Text className="text-sm font-bold text-foreground">{wsPrivate ? "Private Workspace" : "Public Workspace"}</Text>
                  <Text className="text-xs text-muted">{wsPrivate ? "Only members with password can join" : "Anyone can discover and join"}</Text>
                </View>
              </View>
              <View className={`w-11 h-6 rounded-full px-0.5 justify-center ${wsPrivate ? "bg-primary items-end" : "bg-border items-start"}`}>
                <View className="w-5 h-5 bg-background rounded-full" />
              </View>
            </TouchableOpacity>

            {wsPrivate && (
              <View className="gap-2">
                <Text className="text-sm font-bold text-foreground">Password *</Text>
                <TextInput
                  className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
                  placeholder="Set a password for this workspace"
                  placeholderTextColor="#9BA1A6"
                  value={wsPassword}
                  onChangeText={setWsPassword}
                  secureTextEntry
                />
                <Text className="text-xs text-muted">Share this password with members you want to invite</Text>
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ── Create Group Modal ── */}
      <Modal visible={grpModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView className="flex-1 bg-background">
          <View className="flex-row items-center justify-between px-4 py-4 border-b border-border">
            <TouchableOpacity onPress={() => { setGrpModal(false); setGrpName(""); setGrpDesc(""); setGrpWorkspace(""); setGrpPassword(""); setGrpPrivate(false); }}>
              <Text className="text-primary text-base font-semibold">Cancel</Text>
            </TouchableOpacity>
            <Text className="text-base font-bold text-foreground">New Group</Text>
            <TouchableOpacity onPress={handleCreateGroup} disabled={grpSaving}>
              {grpSaving ? <ActivityIndicator size="small" color="#0a7ea4" /> : <Text className="text-primary text-base font-bold">Create</Text>}
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
            <View className="gap-2">
              <Text className="text-sm font-bold text-foreground">Group Name *</Text>
              <TextInput
                className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
                placeholder="e.g. Physics Study Group"
                placeholderTextColor="#9BA1A6"
                value={grpName} onChangeText={setGrpName}
              />
            </View>
            <View className="gap-2">
              <Text className="text-sm font-bold text-foreground">Description</Text>
              <TextInput
                className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
                placeholder="What will you study?"
                placeholderTextColor="#9BA1A6"
                value={grpDesc} onChangeText={setGrpDesc}
                multiline style={{ minHeight: 80, textAlignVertical: "top" }}
              />
            </View>
            <View className="gap-2">
              <Text className="text-sm font-bold text-foreground">Workspace *</Text>
              {allWorkspaces.map((ws) => (
                <TouchableOpacity
                  key={ws.id}
                  className={`p-3 rounded-xl border flex-row items-center gap-3 ${grpWorkspace === ws.id ? "bg-primary border-primary" : "bg-surface border-border"}`}
                  onPress={() => setGrpWorkspace(ws.id)}
                  activeOpacity={0.8}
                >
                  <Text className="text-lg">🏢</Text>
                  <Text className={`font-semibold flex-1 ${grpWorkspace === ws.id ? "text-background" : "text-foreground"}`}>{ws.name}</Text>
                  {grpWorkspace === ws.id && <Text className="text-background">✓</Text>}
                </TouchableOpacity>
              ))}
            </View>

            {/* Privacy toggle */}
            <TouchableOpacity
              className={`flex-row items-center justify-between p-4 rounded-xl border ${grpPrivate ? "bg-primary/10 border-primary/30" : "bg-surface border-border"}`}
              onPress={() => setGrpPrivate(!grpPrivate)}
              activeOpacity={0.8}
            >
              <View className="flex-row items-center gap-3">
                <Text className="text-xl">{grpPrivate ? "🔒" : "🌐"}</Text>
                <View>
                  <Text className="text-sm font-bold text-foreground">{grpPrivate ? "Private Group" : "Public Group"}</Text>
                  <Text className="text-xs text-muted">{grpPrivate ? "Only members with password can join" : "Anyone can discover and join"}</Text>
                </View>
              </View>
              <View className={`w-11 h-6 rounded-full px-0.5 justify-center ${grpPrivate ? "bg-primary items-end" : "bg-border items-start"}`}>
                <View className="w-5 h-5 bg-background rounded-full" />
              </View>
            </TouchableOpacity>

            {grpPrivate && (
              <View className="gap-2">
                <Text className="text-sm font-bold text-foreground">Password *</Text>
                <TextInput
                  className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
                  placeholder="Set a password for this group"
                  placeholderTextColor="#9BA1A6"
                  value={grpPassword}
                  onChangeText={setGrpPassword}
                  secureTextEntry
                />
                <Text className="text-xs text-muted">Share this password with members you want to invite</Text>
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ── Join with Password Modal ── */}
      <Modal visible={joinModal} animationType="fade" transparent>
        <View className="flex-1 bg-black/60 items-center justify-center px-6">
          <View className="bg-background rounded-2xl p-6 w-full border border-border gap-4">
            <View className="items-center gap-2">
              <Text className="text-4xl">🔒</Text>
              <Text className="text-lg font-bold text-foreground">Password Required</Text>
              <Text className="text-sm text-muted text-center">
                "{joinTarget?.item.name}" is a private {joinTarget?.type}. Enter the password to join.
              </Text>
            </View>
            <TextInput
              className="bg-surface border border-border rounded-xl px-4 py-3 text-foreground"
              placeholder="Enter password"
              placeholderTextColor="#9BA1A6"
              value={joinPassword}
              onChangeText={setJoinPassword}
              secureTextEntry
              autoFocus
            />
            <View className="flex-row gap-3">
              <TouchableOpacity
                className="flex-1 bg-surface border border-border rounded-xl py-3 items-center"
                onPress={() => { setJoinModal(false); setJoinTarget(null); setJoinPassword(""); }}
                activeOpacity={0.8}
              >
                <Text className="font-bold text-foreground">Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                className="flex-1 bg-primary rounded-xl py-3 items-center"
                onPress={handleJoinWithPassword}
                disabled={joinLoading}
                activeOpacity={0.8}
              >
                {joinLoading
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <Text className="font-bold text-background">Join</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}
