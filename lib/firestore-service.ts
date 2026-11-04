import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
  QueryConstraint,
} from "firebase/firestore";
import { db } from "./firebase";

// Document types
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
  password?: string;
  rating: number;
  downloads: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface User {
  id: string;
  uid: string;
  name: string;
  email: string;
  photoUrl?: string;
  bio?: string;
  coins: number;
  documentsUploaded: number;
  groupsJoined: number;
  createdAt: Timestamp;
}

export interface Chat {
  id: string;
  participants: string[];
  participantNames: string[];
  lastMessage: string;
  lastMessageTime: Timestamp;
  createdAt: Timestamp;
}

export interface Message {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: Timestamp;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  createdBy: string;
  createdByName: string;
  members: string[];
  memberCount: number;
  createdAt: Timestamp;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  workspaceId: string;
  createdBy: string;
  createdByName: string;
  members: string[];
  memberCount: number;
  createdAt: Timestamp;
}

export interface CoinTransaction {
  id: string;
  userId: string;
  type: "earn" | "spend";
  amount: number;
  reason: string;
  createdAt: any;
}

// ── User helpers ─────────────────────────────────────────────────────────────

// Get the Firestore document ID for a user by their uid field
async function getUserDocId(userId: string): Promise<string | null> {
  const q = query(collection(db, "users"), where("uid", "==", userId));
  const snap = await getDocs(q);
  if (!snap.empty) return snap.docs[0].id;
  return null;
}

export async function createUserProfile(
  userId: string,
  userData: { name: string; email: string; photoUrl?: string }
) {
  try {
    // Use setDoc with the uid as document ID so updateUserCoins can find it easily
    await setDoc(doc(db, "users", userId), {
      uid: userId,
      ...userData,
      coins: 10, // Starting coins
      documentsUploaded: 0,
      groupsJoined: 0,
      createdAt: Timestamp.now(),
    });
  } catch (error) {
    console.error("Error creating user profile:", error);
    throw error;
  }
}

export async function getUserProfile(userId: string): Promise<User | null> {
  try {
    // First try direct doc lookup (new format)
    const directSnap = await getDoc(doc(db, "users", userId));
    if (directSnap.exists()) {
      return { id: directSnap.id, ...directSnap.data() } as User;
    }
    // Fallback: query by uid field (old format)
    const q = query(collection(db, "users"), where("uid", "==", userId));
    const snap = await getDocs(q);
    if (!snap.empty) {
      return { id: snap.docs[0].id, ...snap.docs[0].data() } as User;
    }
    return null;
  } catch (error) {
    console.error("Error fetching user profile:", error);
    throw error;
  }
}

export async function ensureUserProfile(
  userId: string,
  displayName: string,
  email: string,
  photoUrl?: string
): Promise<User> {
  const existing = await getUserProfile(userId);
  if (existing) return existing;
  await createUserProfile(userId, { name: displayName, email, photoUrl });
  return (await getUserProfile(userId))!;
}

export async function updateUserCoins(
  userId: string,
  coins: number,
  lastDailyBonus?: string
) {
  try {
    const updateData: any = { coins };
    if (lastDailyBonus !== undefined) updateData.lastDailyBonus = lastDailyBonus;

    // Try direct doc first (new format)
    const directRef = doc(db, "users", userId);
    const directSnap = await getDoc(directRef);
    if (directSnap.exists()) {
      await updateDoc(directRef, updateData);
      return;
    }

    // Fallback: find by uid field (old format)
    const docId = await getUserDocId(userId);
    if (docId) {
      await updateDoc(doc(db, "users", docId), updateData);
    } else {
      // Create profile with coins if missing
      await setDoc(directRef, {
        uid: userId,
        name: "Student",
        email: "",
        coins,
        documentsUploaded: 0,
        groupsJoined: 0,
        createdAt: Timestamp.now(),
        ...updateData,
      });
    }
  } catch (error) {
    console.error("Error updating coins:", error);
    throw error;
  }
}

// ── Document operations ───────────────────────────────────────────────────────

export async function uploadDocument(
  documentData: Omit<Document, "id" | "createdAt" | "updatedAt">
) {
  try {
    const docRef = await addDoc(collection(db, "documents"), {
      ...documentData,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    return docRef.id;
  } catch (error) {
    console.error("Error uploading document:", error);
    throw error;
  }
}

export async function getDocuments(constraints: QueryConstraint[] = []) {
  try {
    const q = query(collection(db, "documents"), ...constraints);
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Document));
  } catch (error) {
    console.error("Error fetching documents:", error);
    throw error;
  }
}

export async function getDocumentById(docId: string) {
  try {
    const docRef = doc(db, "documents", docId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) return { id: docSnap.id, ...docSnap.data() } as Document;
    return null;
  } catch (error) {
    console.error("Error fetching document:", error);
    throw error;
  }
}

export async function searchDocuments(searchTerm: string) {
  try {
    const q = query(
      collection(db, "documents"),
      where("visibility", "==", "public"),
      orderBy("createdAt", "desc")
    );
    const snapshot = await getDocs(q);
    const documents = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Document));
    return documents.filter(
      (d) =>
        d.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        d.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        d.subject.toLowerCase().includes(searchTerm.toLowerCase())
    );
  } catch (error) {
    console.error("Error searching documents:", error);
    throw error;
  }
}

export async function updateDocumentRating(docId: string, newRating: number) {
  try {
    await updateDoc(doc(db, "documents", docId), {
      rating: newRating,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error("Error updating rating:", error);
    throw error;
  }
}

export async function incrementDocumentDownloads(docId: string) {
  try {
    const docRef = doc(db, "documents", docId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      await updateDoc(docRef, {
        downloads: (docSnap.data().downloads || 0) + 1,
        updatedAt: Timestamp.now(),
      });
    }
  } catch (error) {
    console.error("Error incrementing downloads:", error);
    throw error;
  }
}

// ── Chat operations ───────────────────────────────────────────────────────────

export async function createChat(participants: string[], participantNames: string[]) {
  try {
    const chatRef = await addDoc(collection(db, "chats"), {
      participants,
      participantNames,
      lastMessage: "",
      lastMessageTime: Timestamp.now(),
      createdAt: Timestamp.now(),
    });
    return chatRef.id;
  } catch (error) {
    console.error("Error creating chat:", error);
    throw error;
  }
}

export async function getUserChats(userId: string) {
  try {
    const q = query(
      collection(db, "chats"),
      where("participants", "array-contains", userId),
      orderBy("lastMessageTime", "desc")
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Chat));
  } catch (error) {
    console.error("Error fetching chats:", error);
    return [];
  }
}

export async function sendMessage(chatId: string, message: Omit<Message, "id">) {
  try {
    const msgRef = await addDoc(collection(db, "messages"), {
      ...message,
      timestamp: Timestamp.now(),
    });
    await updateDoc(doc(db, "chats", chatId), {
      lastMessage: message.text,
      lastMessageTime: Timestamp.now(),
    });
    return msgRef.id;
  } catch (error) {
    console.error("Error sending message:", error);
    throw error;
  }
}

export async function getChatMessages(chatId: string) {
  try {
    const q = query(
      collection(db, "messages"),
      where("chatId", "==", chatId),
      orderBy("timestamp", "asc")
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Message));
  } catch (error) {
    console.error("Error fetching messages:", error);
    throw error;
  }
}

// ── Workspace operations ──────────────────────────────────────────────────────

export async function createWorkspace(workspaceData: Omit<Workspace, "id" | "createdAt">) {
  try {
    const wsRef = await addDoc(collection(db, "workspaces"), {
      ...workspaceData,
      createdAt: Timestamp.now(),
    });
    return wsRef.id;
  } catch (error) {
    console.error("Error creating workspace:", error);
    throw error;
  }
}

export async function getWorkspaces() {
  try {
    const q = query(collection(db, "workspaces"), orderBy("createdAt", "desc"));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Workspace));
  } catch (error) {
    console.error("Error fetching workspaces:", error);
    return [];
  }
}

export async function getUserWorkspaces(userId: string) {
  try {
    const q = query(
      collection(db, "workspaces"),
      where("members", "array-contains", userId)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Workspace));
  } catch (error) {
    console.error("Error fetching user workspaces:", error);
    return [];
  }
}

export async function joinWorkspace(workspaceId: string, userId: string) {
  try {
    const wsRef = doc(db, "workspaces", workspaceId);
    const snap = await getDoc(wsRef);
    if (!snap.exists()) throw new Error("Workspace not found");
    const data = snap.data();
    const members: string[] = data.members || [];
    if (members.includes(userId)) return;
    await updateDoc(wsRef, {
      members: [...members, userId],
      memberCount: (data.memberCount || 0) + 1,
    });
  } catch (error) {
    console.error("Error joining workspace:", error);
    throw error;
  }
}

// ── Group operations ──────────────────────────────────────────────────────────

export async function createGroup(groupData: Omit<Group, "id" | "createdAt">) {
  try {
    const groupRef = await addDoc(collection(db, "groups"), {
      ...groupData,
      createdAt: Timestamp.now(),
    });
    return groupRef.id;
  } catch (error) {
    console.error("Error creating group:", error);
    throw error;
  }
}

export async function getWorkspaceGroups(workspaceId: string) {
  try {
    const q = query(
      collection(db, "groups"),
      where("workspaceId", "==", workspaceId),
      orderBy("createdAt", "desc")
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Group));
  } catch (error) {
    console.error("Error fetching groups:", error);
    return [];
  }
}

export async function getUserGroups(userId: string) {
  try {
    const q = query(
      collection(db, "groups"),
      where("members", "array-contains", userId)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Group));
  } catch (error) {
    console.error("Error fetching user groups:", error);
    return [];
  }
}

export async function joinGroup(groupId: string, userId: string) {
  try {
    const groupRef = doc(db, "groups", groupId);
    const snap = await getDoc(groupRef);
    if (!snap.exists()) throw new Error("Group not found");
    const data = snap.data();
    const members: string[] = data.members || [];
    if (members.includes(userId)) return;
    await updateDoc(groupRef, {
      members: [...members, userId],
      memberCount: (data.memberCount || 0) + 1,
    });
  } catch (error) {
    console.error("Error joining group:", error);
    throw error;
  }
}

// ── Coin transactions ─────────────────────────────────────────────────────────

export async function addCoinTransaction(
  userId: string,
  tx: Omit<CoinTransaction, "id" | "userId" | "createdAt">
) {
  try {
    await addDoc(collection(db, "coinTransactions"), {
      ...tx,
      userId,
      createdAt: Timestamp.now(),
    });
  } catch (e) {
    console.error("Error saving coin transaction:", e);
  }
}

export async function getCoinTransactions(userId: string): Promise<CoinTransaction[]> {
  try {
    const q = query(
      collection(db, "coinTransactions"),
      where("userId", "==", userId),
      orderBy("createdAt", "desc"),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as CoinTransaction));
  } catch (e) {
    console.error("Error fetching transactions:", e);
    return [];
  }
}
