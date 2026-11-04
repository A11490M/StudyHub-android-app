import {
  collection, getDocs, getDoc, doc,
  updateDoc, deleteDoc, query, orderBy,
  where, Timestamp, addDoc, setDoc, onSnapshot,
} from "firebase/firestore";
import { db } from "./firebase";

// ─── ADMIN CHECK ─────────────────────────────────────────────────────────────
export const ADMIN_UIDS = ["5uve99rFA6X6HjLPeAIS16DKyW62"];

export function isAdmin(uid: string | undefined): boolean {
  if (!uid) return false;
  return ADMIN_UIDS.includes(uid);
}

export async function checkIsAdmin(uid: string | undefined): Promise<boolean> {
  if (!uid) return false;
  if (ADMIN_UIDS.includes(uid)) return true;
  try {
    const snap = await getDoc(doc(db, "admins", uid));
    return snap.exists();
  } catch { return false; }
}

// ─── STATS ───────────────────────────────────────────────────────────────────
export async function getAdminStats() {
  const [d, u, w, g] = await Promise.all([
    getDocs(collection(db, "documents")),
    getDocs(collection(db, "users")),
    getDocs(collection(db, "workspaces")),
    getDocs(collection(db, "groups")),
  ]);
  return {
    totalDocuments: d.size,
    totalUsers: u.size,
    totalWorkspaces: w.size,
    totalGroups: g.size,
  };
}

// ─── DOCUMENTS ───────────────────────────────────────────────────────────────
export async function adminGetAllDocuments() {
  const snap = await getDocs(collection(db, "documents"));
  const docs = snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
  docs.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
  return docs;
}
export async function adminUpdateDocument(docId: string, data: Record<string, any>) {
  await updateDoc(doc(db, "documents", docId), { ...data, updatedAt: Timestamp.now() });
}
export async function adminDeleteDocument(docId: string) {
  await deleteDoc(doc(db, "documents", docId));
}
export async function adminToggleDocumentVisibility(docId: string, current: string) {
  const next = current === "public" ? "private" : "public";
  await adminUpdateDocument(docId, { visibility: next });
  return next;
}

// ─── USERS ───────────────────────────────────────────────────────────────────
export async function adminGetAllUsers() {
  const snap = await getDocs(collection(db, "users"));
  const users = snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
  users.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
  return users;
}
export async function adminUpdateUserCoins(userId: string, coins: number) {
  // Try direct doc ID first, then query by uid field
  const directRef = doc(db, "users", userId);
  const directSnap = await getDoc(directRef);
  if (directSnap.exists()) {
    await updateDoc(directRef, { coins });
    return;
  }
  const snap = await getDocs(query(collection(db, "users"), where("uid", "==", userId)));
  if (!snap.empty) await updateDoc(snap.docs[0].ref, { coins });
}
export async function adminBanUser(userId: string, banned: boolean) {
  const directRef = doc(db, "users", userId);
  const directSnap = await getDoc(directRef);
  if (directSnap.exists()) {
    await updateDoc(directRef, { banned, bannedAt: banned ? Timestamp.now() : null });
    return;
  }
  const snap = await getDocs(query(collection(db, "users"), where("uid", "==", userId)));
  if (!snap.empty) await updateDoc(snap.docs[0].ref, { banned, bannedAt: banned ? Timestamp.now() : null });
}
export async function adminDeleteUser(userId: string) {
  const directRef = doc(db, "users", userId);
  const directSnap = await getDoc(directRef);
  if (directSnap.exists()) { await deleteDoc(directRef); return; }
  const snap = await getDocs(query(collection(db, "users"), where("uid", "==", userId)));
  if (!snap.empty) await deleteDoc(snap.docs[0].ref);
}
export async function adminAirdropCoins(amount: number, reason: string) {
  const snap = await getDocs(collection(db, "users"));
  await Promise.all(snap.docs.map(d =>
    updateDoc(d.ref, { coins: (d.data().coins ?? 0) + amount })
  ));
  await Promise.all(snap.docs.map(d =>
    addDoc(collection(db, "coinTransactions"), {
      userId: d.data().uid || d.id,
      type: "earn",
      amount,
      reason: reason || "Admin airdrop",
      createdAt: Timestamp.now(),
    })
  ));
  return snap.size;
}

// ─── GROUPS ──────────────────────────────────────────────────────────────────
export async function adminGetAllGroups() {
  const snap = await getDocs(collection(db, "groups"));
  const groups = snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
  groups.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
  return groups;
}
export async function adminDeleteGroup(groupId: string) {
  await deleteDoc(doc(db, "groups", groupId));
}

// ─── WORKSPACES ──────────────────────────────────────────────────────────────
export async function adminGetAllWorkspaces() {
  const snap = await getDocs(collection(db, "workspaces"));
  const ws = snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
  ws.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
  return ws;
}
export async function adminDeleteWorkspace(workspaceId: string) {
  await deleteDoc(doc(db, "workspaces", workspaceId));
}

// ─── ANNOUNCEMENTS ───────────────────────────────────────────────────────────
export async function adminGetAnnouncements() {
  const snap = await getDocs(collection(db, "announcements"));
  const ann = snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
  ann.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
  return ann;
}
export async function adminCreateAnnouncement(
  title: string,
  message: string,
  adminName: string,
  type: "info" | "warning" | "success" | "urgent" = "info",
  pinned = false,
) {
  await addDoc(collection(db, "announcements"), {
    title, message, adminName, type, pinned,
    createdAt: Timestamp.now(),
    active: true,
  });
}
export async function adminDeleteAnnouncement(id: string) {
  await deleteDoc(doc(db, "announcements", id));
}
export async function adminPinAnnouncement(id: string, pinned: boolean) {
  await updateDoc(doc(db, "announcements", id), { pinned });
}

// ─── APP SETTINGS ─────────────────────────────────────────────────────────────
export interface AppSettings {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  bannerEnabled: boolean;
  bannerImageUrl: string;
  bannerTitle: string;
  downloadCosts: { notes: number; books: number; papers: number };
  welcomeBonus: number;
  dailyBonus: number;
  uploadBonus: number;
}
export const DEFAULT_SETTINGS: AppSettings = {
  maintenanceMode: false,
  maintenanceMessage: "We're performing maintenance. Back soon!",
  bannerEnabled: false,
  bannerImageUrl: "",
  bannerTitle: "",
  downloadCosts: { notes: 6, books: 10, papers: 8 },
  welcomeBonus: 10,
  dailyBonus: 5,
  uploadBonus: 3,
};
export async function getAppSettings(): Promise<AppSettings> {
  try {
    const snap = await getDoc(doc(db, "appSettings", "main"));
    return snap.exists() ? { ...DEFAULT_SETTINGS, ...snap.data() } as AppSettings : DEFAULT_SETTINGS;
  } catch { return DEFAULT_SETTINGS; }
}
export async function saveAppSettings(settings: Partial<AppSettings>) {
  await setDoc(doc(db, "appSettings", "main"), { ...settings, updatedAt: Timestamp.now() }, { merge: true });
}
export function subscribeAppSettings(cb: (s: AppSettings) => void) {
  return onSnapshot(
    doc(db, "appSettings", "main"),
    snap => cb(snap.exists() ? { ...DEFAULT_SETTINGS, ...snap.data() } as AppSettings : DEFAULT_SETTINGS),
    () => cb(DEFAULT_SETTINGS)
  );
}
export function subscribeAnnouncements(cb: (a: any[]) => void) {
  return onSnapshot(
    collection(db, "announcements"),
    snap => {
      const ann = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      ann.sort((a: any, b: any) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      cb(ann);
    },
    () => cb([])
  );
}
