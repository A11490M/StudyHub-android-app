import {
  collection, addDoc, getDocs, getDoc, doc,
  updateDoc, deleteDoc, query, where,
  limit, Timestamp, onSnapshot, increment,
  serverTimestamp, setDoc, arrayUnion, arrayRemove, runTransaction,
} from "firebase/firestore";
import { db } from "./firebase";
import { hashPassword, verifyPassword } from "./crypto-utils";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  bio?: string;
  isAnonymous: boolean;
  documentsUploaded: number;
  groupsJoined: number;
  bookmarks: string[];        // document IDs
  pushToken?: string;
  createdAt: Timestamp;
}

export interface Document {
  id: string;
  title: string;
  description: string;
  category: "notes" | "books" | "papers";
  subject: string;
  uploadedBy: string;
  uploadedByName: string;
  fileUrl: string;
  fileName: string;
  fileSize: number;
  visibility: "public" | "private";
  isPasswordProtected: boolean;
  passwordHash?: string;      // SHA-256 hashed
  rating: number;
  ratingCount: number;
  downloads: number;
  createdAt: Timestamp;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  subject: string;
  createdBy: string;
  createdByName: string;
  members: string[];
  memberNames: string[];
  memberCount: number;
  isPublic: boolean;
  isPasswordProtected: boolean;
  passwordHash?: string;      // SHA-256 hashed
  lastMessage: string;
  lastActivity: Timestamp;
  createdAt: Timestamp;
}

export interface Message {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  text: string;
  fileUrl?: string;
  fileName?: string;
  type: "text" | "file";
  timestamp: Timestamp;
}

export interface Notification {
  id: string;
  uid: string;
  type: "message" | "upload" | "join";
  title: string;
  body: string;
  groupId?: string;
  docId?: string;
  read: boolean;
  createdAt: Timestamp;
}

// ─── Password Helpers ─────────────────────────────────────────────────────────

export { hashPassword, verifyPassword };

// ─── User Operations ──────────────────────────────────────────────────────────

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (snap.exists()) return { uid: snap.id, ...snap.data() } as UserProfile;
    return null;
  } catch (_) { return null; }
}

export async function updateUserProfile(uid: string, data: Partial<UserProfile>) {
  await updateDoc(doc(db, "users", uid), data);
}

export async function updateProfilePhoto(uid: string, photoURL: string) {
  await updateDoc(doc(db, "users", uid), { photoURL });
}

export async function savePushToken(uid: string, token: string) {
  try { await updateDoc(doc(db, "users", uid), { pushToken: token }); } catch (_) {}
}

// ─── Bookmark Operations ──────────────────────────────────────────────────────

export async function addBookmark(uid: string, docId: string) {
  await updateDoc(doc(db, "users", uid), { bookmarks: arrayUnion(docId) });
}

export async function removeBookmark(uid: string, docId: string) {
  await updateDoc(doc(db, "users", uid), { bookmarks: arrayRemove(docId) });
}

export async function getBookmarkedDocuments(uid: string): Promise<Document[]> {
  try {
    const profile = await getUserProfile(uid);
    if (!profile?.bookmarks?.length) return [];
    // Fetch in batches of 10 (Firestore 'in' limit)
    const bookmarkIds = profile.bookmarks.slice(0, 30);
    const results: Document[] = [];
    for (let i = 0; i < bookmarkIds.length; i += 10) {
      const batch = bookmarkIds.slice(i, i + 10);
      const q = query(collection(db, "documents"), where("__name__", "in", batch));
      const snap = await getDocs(q);
      snap.docs.forEach((d) => results.push({ id: d.id, ...d.data() } as Document));
    }
    return results.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (_) { return []; }
}

// ─── Notification Operations ──────────────────────────────────────────────────

export async function createNotification(data: Omit<Notification, "id" | "createdAt">) {
  try {
    await addDoc(collection(db, "notifications"), {
      ...data,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (_) {}
}

export function subscribeToNotifications(uid: string, callback: (notifs: Notification[]) => void) {
  // Single where clause avoids composite index requirement
  const q = query(
    collection(db, "notifications"),
    where("uid", "==", uid),
    limit(50)
  );
  return onSnapshot(q, (snap) => {
    const notifs = snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as Notification))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    callback(notifs);
  }, (_) => { callback([]); });
}

export async function markNotificationRead(notifId: string) {
  try { await updateDoc(doc(db, "notifications", notifId), { read: true }); } catch (_) {}
}

export async function markAllNotificationsRead(uid: string) {
  try {
    const q = query(collection(db, "notifications"), where("uid", "==", uid), where("read", "==", false));
    const snap = await getDocs(q);
    await Promise.all(snap.docs.map((d) => updateDoc(d.ref, { read: true })));
  } catch (_) {}
}

// ─── Document Operations ──────────────────────────────────────────────────────

export async function createDocument(data: Omit<Document, "id" | "createdAt">) {
  try {
    const ref = await addDoc(collection(db, "documents"), {
      ...data,
      createdAt: serverTimestamp(),
    });
    try {
      await updateDoc(doc(db, "users", data.uploadedBy), { documentsUploaded: increment(1) });
    } catch (_) {}
    return ref.id;
  } catch (err) {
    console.error("createDocument error:", err);
    throw err;
  }
}

export async function deleteDocument(docId: string, uid: string) {
  const ref = doc(db, "documents", docId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("Document not found");
  if (snap.data().uploadedBy !== uid) throw new Error("Not authorized");
  await deleteDoc(ref);
  try { await updateDoc(doc(db, "users", uid), { documentsUploaded: increment(-1) }); } catch (_) {}
}

export function subscribeToDocuments(callback: (docs: Document[]) => void) {
  const q = query(collection(db, "documents"), where("visibility", "==", "public"), limit(100));
  return onSnapshot(q, (snap) => {
    const docs = snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as Document))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    callback(docs);
  }, (err) => console.error("subscribeToDocuments:", err));
}

export async function getPublicDocuments(): Promise<Document[]> {
  try {
    const q = query(collection(db, "documents"), where("visibility", "==", "public"), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as Document))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (_) { return []; }
}

export async function getUserDocuments(uid: string): Promise<Document[]> {
  try {
    const q = query(collection(db, "documents"), where("uploadedBy", "==", uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as Document))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (_) { return []; }
}

export async function incrementDownloads(docId: string) {
  try { await updateDoc(doc(db, "documents", docId), { downloads: increment(1) }); } catch (_) {}
}

export async function rateDocument(docId: string, uid: string, stars: number) {
  try {
    const ratingRef = doc(db, "documents", docId, "ratings", uid);
    const existing = await getDoc(ratingRef);
    const docRef = doc(db, "documents", docId);
    const docSnap = await getDoc(docRef);
    if (!docSnap.exists()) return;
    const data = docSnap.data();
    const count = data.ratingCount || 0;
    const current = data.rating || 0;
    if (existing.exists()) {
      const old = existing.data().stars;
      const newAvg = ((current * count) - old + stars) / count;
      await updateDoc(docRef, { rating: Math.round(newAvg * 10) / 10 });
    } else {
      const newCount = count + 1;
      const newAvg = ((current * count) + stars) / newCount;
      await updateDoc(docRef, { rating: Math.round(newAvg * 10) / 10, ratingCount: newCount });
    }
    await setDoc(ratingRef, { stars, uid, updatedAt: serverTimestamp() });
  } catch (err) { throw err; }
}

export async function getUserRating(docId: string, uid: string): Promise<number> {
  try {
    const snap = await getDoc(doc(db, "documents", docId, "ratings", uid));
    return snap.exists() ? snap.data().stars : 0;
  } catch (_) { return 0; }
}

// ─── Group Operations ─────────────────────────────────────────────────────────

export async function createGroup(data: Omit<Group, "id" | "createdAt" | "lastActivity">): Promise<string> {
  try {
    const ref = await addDoc(collection(db, "groups"), {
      ...data,
      lastMessage: "",
      lastActivity: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
    try { await updateDoc(doc(db, "users", data.createdBy), { groupsJoined: increment(1) }); } catch (_) {}
    return ref.id;
  } catch (err) {
    console.error("createGroup error:", err);
    throw err;
  }
}

export async function deleteGroup(groupId: string, uid: string) {
  const ref = doc(db, "groups", groupId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("Group not found");
  if (snap.data().createdBy !== uid) throw new Error("Not authorized");
  await deleteDoc(ref);
  try {
    const msgs = await getDocs(query(collection(db, "messages"), where("groupId", "==", groupId)));
    await Promise.all(msgs.docs.map((d) => deleteDoc(d.ref)));
  } catch (_) {}
  try { await updateDoc(doc(db, "users", uid), { groupsJoined: increment(-1) }); } catch (_) {}
}

export async function getAllGroups(): Promise<Group[]> {
  try {
    const q = query(collection(db, "groups"), where("isPublic", "==", true), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as Group))
      .sort((a, b) => (b.lastActivity?.toMillis?.() || 0) - (a.lastActivity?.toMillis?.() || 0));
  } catch (_) { return []; }
}

export async function getUserGroups(uid: string): Promise<Group[]> {
  try {
    const q = query(collection(db, "groups"), where("members", "array-contains", uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as Group))
      .sort((a, b) => (b.lastActivity?.toMillis?.() || 0) - (a.lastActivity?.toMillis?.() || 0));
  } catch (_) { return []; }
}

// Fixed: uses Firestore transaction to prevent race condition on memberCount
export async function joinGroup(groupId: string, uid: string, displayName: string) {
  const groupRef = doc(db, "groups", groupId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(groupRef);
    if (!snap.exists()) throw new Error("Group not found");
    const group = snap.data() as Group;
    if (group.members?.includes(uid)) return;
    tx.update(groupRef, {
      members: arrayUnion(uid),
      memberNames: arrayUnion(displayName),
      memberCount: (group.memberCount || 0) + 1,
    });
  });
  try { await updateDoc(doc(db, "users", uid), { groupsJoined: increment(1) }); } catch (_) {}
}

// Fixed: uses transaction to prevent memberCount going negative
export async function leaveGroup(groupId: string, uid: string, displayName: string) {
  const groupRef = doc(db, "groups", groupId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(groupRef);
    if (!snap.exists()) return;
    const group = snap.data() as Group;
    if (!group.members?.includes(uid)) return;
    const newCount = Math.max(0, (group.memberCount || 1) - 1);
    tx.update(groupRef, {
      members: arrayRemove(uid),
      memberNames: arrayRemove(displayName),
      memberCount: newCount,
    });
  });
  try { await updateDoc(doc(db, "users", uid), { groupsJoined: increment(-1) }); } catch (_) {}
}

// ─── Message Operations ───────────────────────────────────────────────────────

export async function sendMessage(groupId: string, msg: Omit<Message, "id" | "timestamp">) {
  await addDoc(collection(db, "messages"), { ...msg, timestamp: serverTimestamp() });
  await updateDoc(doc(db, "groups", groupId), {
    lastMessage: msg.text || "📎 File",
    lastActivity: serverTimestamp(),
  });

  // Notify group members (excluding sender)
  try {
    const groupSnap = await getDoc(doc(db, "groups", groupId));
    if (groupSnap.exists()) {
      const group = groupSnap.data() as Group;
      const otherMembers = (group.members || []).filter((m) => m !== msg.senderId);
      await Promise.all(
        otherMembers.map((uid) =>
          createNotification({
            uid,
            type: "message",
            title: `${msg.senderName} in ${group.name}`,
            body: msg.text || "Sent a file",
            groupId,
            read: false,
          })
        )
      );
    }
  } catch (_) {}
}

export function subscribeToMessages(groupId: string, callback: (messages: Message[]) => void) {
  const q = query(collection(db, "messages"), where("groupId", "==", groupId), limit(200));
  return onSnapshot(q, (snap) => {
    const msgs = snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as Message))
      .sort((a, b) => (a.timestamp?.toMillis?.() || 0) - (b.timestamp?.toMillis?.() || 0));
    callback(msgs);
  }, (err) => console.error("subscribeToMessages:", err));
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export const formatTimeAgo = (ts: Timestamp | null | undefined): string => {
  if (!ts?.toDate) return "";
  const date = ts.toDate();
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
};

export const formatFileSize = (bytes: number): string => {
  if (!bytes) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export async function getDocumentById(id: string): Promise<Document | null> {
  try {
    const snap = await getDoc(doc(db, "documents", id));
    if (snap.exists()) return { id: snap.id, ...snap.data() } as Document;
    return null;
  } catch (_) { return null; }
}

export const incrementDocumentDownloads = incrementDownloads;

// ─── Coin System ──────────────────────────────────────────────────────────────

export async function getUserCoins(uid: string): Promise<number> {
  try {
    const snap = await getDoc(doc(db, "users", uid));
    return snap.exists() ? (snap.data().coins ?? 0) : 0;
  } catch (_) { return 0; }
}

export async function awardCoins(uid: string, amount: number, reason: string) {
  try {
    await updateDoc(doc(db, "users", uid), { coins: increment(amount) });
    await addDoc(collection(db, "coinTransactions"), {
      uid, amount, reason, type: "credit",
      createdAt: serverTimestamp(),
    });
  } catch (_) {}
}

export async function spendCoins(uid: string, amount: number, reason: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (!snap.exists()) return false;
    const current = snap.data().coins ?? 0;
    if (current < amount) return false;
    await updateDoc(doc(db, "users", uid), { coins: increment(-amount) });
    await addDoc(collection(db, "coinTransactions"), {
      uid, amount: -amount, reason, type: "debit",
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (_) { return false; }
}

export async function getCoinTransactions(uid: string) {
  try {
    const q = query(
      collection(db, "coinTransactions"),
      where("uid", "==", uid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a: any, b: any) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (_) { return []; }
}

export async function initUserCoins(uid: string) {
  // Give 10 free coins to new users — called on first sign up
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (snap.exists() && snap.data().coins === undefined) {
      await updateDoc(doc(db, "users", uid), { coins: 10 });
    }
  } catch (_) {}
}

// ─── Streak System ────────────────────────────────────────────────────────────

export async function updateLoginStreak(uid: string): Promise<{ streak: number; bonusCoins: number }> {
  try {
    const userRef = doc(db, "users", uid);
    const snap    = await getDoc(userRef);
    if (!snap.exists()) return { streak: 0, bonusCoins: 0 };

    const data      = snap.data();
    const today     = new Date().toDateString();
    const lastLogin = data.lastLoginDate || "";
    const yesterday = new Date(Date.now() - 86400000).toDateString();

    let streak    = data.loginStreak || 0;
    let bonusCoins = 0;

    if (lastLogin === today) return { streak, bonusCoins: 0 };
    if (lastLogin === yesterday) {
      streak += 1;
    } else {
      streak = 1;
    }

    // Bonus coins every 7 days
    if (streak % 7 === 0) {
      bonusCoins = 5;
      await awardCoins(uid, bonusCoins, `streak_${streak}`);
    }

    await updateDoc(userRef, { loginStreak: streak, lastLoginDate: today });
    return { streak, bonusCoins };
  } catch (_) { return { streak: 0, bonusCoins: 0 }; }
}

// ─── Leaderboard ─────────────────────────────────────────────────────────────

export async function getLeaderboard(): Promise<UserProfile[]> {
  try {
    const q    = query(collection(db, "users"), limit(10));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() } as any))
      .sort((a: any, b: any) => (b.documentsUploaded || 0) - (a.documentsUploaded || 0))
      .slice(0, 10);
  } catch (_) { return []; }
}

// ─── Report Document ──────────────────────────────────────────────────────────

export async function reportDocument(docId: string, uid: string, reason: string) {
  try {
    await addDoc(collection(db, "reports"), {
      docId, reportedBy: uid, reason,
      createdAt: serverTimestamp(), status: "pending",
    });
  } catch (_) {}
}

// ─── Trending Documents ───────────────────────────────────────────────────────

export async function getTrendingDocuments(): Promise<Document[]> {
  try {
    const q    = query(collection(db, "documents"), limit(50));
    const snap = await getDocs(q);
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() } as any))
      .filter((d: any) => d.createdAt?.toMillis?.() > weekAgo || (d.downloads || 0) > 0)
      .sort((a: any, b: any) => (b.downloads || 0) - (a.downloads || 0))
      .slice(0, 10);
  } catch (_) { return []; }
}

// ─── Subject Collections ──────────────────────────────────────────────────────

export async function getDocumentsBySubject(subject: string): Promise<Document[]> {
  try {
    const q    = query(collection(db, "documents"), where("subject", "==", subject), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
  } catch (_) { return []; }
}

// ─── Group Announcements ──────────────────────────────────────────────────────

export async function pinGroupAnnouncement(groupId: string, message: string, uid: string) {
  try {
    await updateDoc(doc(db, "groups", groupId), {
      pinnedAnnouncement: message,
      pinnedBy: uid,
      pinnedAt: serverTimestamp(),
    });
  } catch (_) {}
}

// ─── Scheduled Study Sessions ─────────────────────────────────────────────────

export async function scheduleStudySession(groupId: string, data: {
  title: string; scheduledAt: Date; description: string; createdBy: string;
}) {
  try {
    await addDoc(collection(db, `groups/${groupId}/sessions`), {
      ...data, scheduledAt: Timestamp.fromDate(data.scheduledAt), createdAt: serverTimestamp(),
    });
  } catch (_) {}
}

export async function getStudySessions(groupId: string) {
  try {
    const q    = query(collection(db, `groups/${groupId}/sessions`), limit(10));
    const snap = await getDocs(q);
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a: any, b: any) => (a.scheduledAt?.toMillis?.() || 0) - (b.scheduledAt?.toMillis?.() || 0));
  } catch (_) { return []; }
}
