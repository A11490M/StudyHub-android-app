import {
  collection, addDoc, getDocs, getDoc, doc,
  updateDoc, query, where, orderBy, limit,
  onSnapshot, Timestamp, setDoc,
} from "firebase/firestore";
import { db } from "./firebase";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ChatRoom {
  id: string;
  type: "group" | "workspace" | "direct";
  name: string;
  description?: string;
  password?: string;
  isPrivate: boolean;
  createdBy: string;
  createdByName: string;
  members: string[];
  memberNames: string[];
  memberCount: number;
  lastMessage: string;
  lastMessageTime: Timestamp | null;
  lastMessageSender: string;
  pinnedMessage?: string;
  workspaceId?: string;
  createdAt: Timestamp;
  // For meet links
  meetLink?: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  text: string;
  type: "text" | "file" | "image" | "system" | "meet";
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  replyTo?: string;
  replyToText?: string;
  replyToSender?: string;
  reactions?: Record<string, string[]>; // emoji -> userIds
  edited?: boolean;
  timestamp: Timestamp;
}

// ── Chat Rooms ────────────────────────────────────────────────────────────────

export async function createChatRoom(
  data: Omit<ChatRoom, "id" | "createdAt" | "lastMessage" | "lastMessageTime" | "lastMessageSender">
): Promise<string> {
  const ref = await addDoc(collection(db, "chatRooms"), {
    ...data,
    lastMessage: "",
    lastMessageTime: null,
    lastMessageSender: "",
    createdAt: Timestamp.now(),
  });
  return ref.id;
}

export async function getChatRooms(): Promise<ChatRoom[]> {
  const q = query(collection(db, "chatRooms"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ChatRoom));
}

export async function getUserChatRooms(userId: string): Promise<ChatRoom[]> {
  const q = query(
    collection(db, "chatRooms"),
    where("members", "array-contains", userId),
    orderBy("lastMessageTime", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ChatRoom));
}

export async function getPublicChatRooms(): Promise<ChatRoom[]> {
  const q = query(
    collection(db, "chatRooms"),
    where("isPrivate", "==", false),
    orderBy("memberCount", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ChatRoom));
}

export async function joinChatRoom(roomId: string, userId: string, userName: string): Promise<void> {
  const ref = doc(db, "chatRooms", roomId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("Room not found");
  const data = snap.data();
  const members: string[] = data.members || [];
  const memberNames: string[] = data.memberNames || [];
  if (members.includes(userId)) return;
  await updateDoc(ref, {
    members: [...members, userId],
    memberNames: [...memberNames, userName],
    memberCount: (data.memberCount || 0) + 1,
  });
  // Send system message
  await addDoc(collection(db, "chatMessages"), {
    roomId,
    senderId: "system",
    senderName: "System",
    text: `${userName} joined the room`,
    type: "system",
    timestamp: Timestamp.now(),
  });
}

export async function leaveChatRoom(roomId: string, userId: string, userName: string): Promise<void> {
  const ref = doc(db, "chatRooms", roomId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data();
  const members: string[] = (data.members || []).filter((m: string) => m !== userId);
  const memberNames: string[] = (data.memberNames || []).filter((n: string) => n !== userName);
  await updateDoc(ref, {
    members,
    memberNames,
    memberCount: Math.max(0, (data.memberCount || 1) - 1),
  });
}

export async function updateRoomMeetLink(roomId: string, meetLink: string): Promise<void> {
  await updateDoc(doc(db, "chatRooms", roomId), { meetLink });
}

// ── Messages ──────────────────────────────────────────────────────────────────

export async function sendChatMessage(
  roomId: string,
  message: Omit<ChatMessage, "id" | "timestamp">
): Promise<string> {
  const ref = await addDoc(collection(db, "chatMessages"), {
    ...message,
    timestamp: Timestamp.now(),
  });
  // Update room's last message
  await updateDoc(doc(db, "chatRooms", roomId), {
    lastMessage: message.type === "file" ? `📎 ${message.fileName}` : message.text,
    lastMessageTime: Timestamp.now(),
    lastMessageSender: message.senderName,
  });
  return ref.id;
}

export function subscribeToMessages(
  roomId: string,
  callback: (messages: ChatMessage[]) => void
): () => void {
  const q = query(
    collection(db, "chatMessages"),
    where("roomId", "==", roomId),
    orderBy("timestamp", "asc"),
    limit(100)
  );
  return onSnapshot(q, (snap) => {
    const msgs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ChatMessage));
    callback(msgs);
  });
}

export async function addReaction(
  messageId: string,
  emoji: string,
  userId: string
): Promise<void> {
  const ref = doc(db, "chatMessages", messageId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const reactions: Record<string, string[]> = snap.data().reactions || {};
  const users = reactions[emoji] || [];
  if (users.includes(userId)) {
    reactions[emoji] = users.filter((u) => u !== userId);
  } else {
    reactions[emoji] = [...users, userId];
  }
  await updateDoc(ref, { reactions });
}

// ── Direct Messages ───────────────────────────────────────────────────────────

export async function getOrCreateDM(
  userId1: string, userName1: string,
  userId2: string, userName2: string
): Promise<string> {
  // Check if DM room already exists
  const q = query(
    collection(db, "chatRooms"),
    where("type", "==", "direct"),
    where("members", "array-contains", userId1)
  );
  const snap = await getDocs(q);
  const existing = snap.docs.find((d) => {
    const members: string[] = d.data().members || [];
    return members.includes(userId2);
  });
  if (existing) return existing.id;

  // Create new DM room
  const ref = await addDoc(collection(db, "chatRooms"), {
    type: "direct",
    name: `${userName1} & ${userName2}`,
    isPrivate: true,
    createdBy: userId1,
    createdByName: userName1,
    members: [userId1, userId2],
    memberNames: [userName1, userName2],
    memberCount: 2,
    lastMessage: "",
    lastMessageTime: null,
    lastMessageSender: "",
    createdAt: Timestamp.now(),
  });
  return ref.id;
}
