// Local in-memory store that simulates Firebase functionality
// All data is stored in memory and resets on app restart
// Replace with real Firebase when credentials are configured

export interface LocalUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  isAnonymous: boolean;
  bio?: string;
  documentsUploaded: number;
  groupsJoined: number;
  createdAt: Date;
}

export interface LocalDocument {
  id: string;
  title: string;
  description: string;
  category: "notes" | "books" | "papers";
  subject: string;
  uploadedBy: string;
  uploadedByName: string;
  fileUrl?: string;
  fileName: string;
  fileSize: number;
  visibility: "public" | "private";
  rating: number;
  downloads: number;
  createdAt: Date;
  content?: string; // base64 or text content
}

export interface LocalGroup {
  id: string;
  name: string;
  description: string;
  createdBy: string;
  createdByName: string;
  members: string[];
  memberNames: string[];
  memberCount: number;
  isPublic: boolean;
  subject?: string;
  createdAt: Date;
  lastActivity: Date;
}

export interface LocalMessage {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  text: string;
  fileUrl?: string;
  fileName?: string;
  timestamp: Date;
  type: "text" | "file" | "image";
}

let currentUser: LocalUser | null = null;
let users: Map<string, LocalUser> = new Map();
let documents: Map<string, LocalDocument> = new Map();
let groups: Map<string, LocalGroup> = new Map();
let messages: Map<string, LocalMessage[]> = new Map(); // groupId -> messages
let authListeners: ((user: LocalUser | null) => void)[] = [];

// Seed some initial data
const seedData = () => {
  // Sample documents
  const sampleDocs: LocalDocument[] = [
    {
      id: "doc1",
      title: "Introduction to Physics - Chapter 1",
      description: "Comprehensive notes on Newton's laws of motion with solved examples and diagrams.",
      category: "notes",
      subject: "Physics",
      uploadedBy: "user_demo",
      uploadedByName: "Rahul Sharma",
      fileName: "physics_ch1.pdf",
      fileSize: 2048000,
      visibility: "public",
      rating: 4.7,
      downloads: 234,
      createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    },
    {
      id: "doc2",
      title: "Organic Chemistry Complete Guide",
      description: "Full organic chemistry notes covering reactions, mechanisms and lab techniques.",
      category: "notes",
      subject: "Chemistry",
      uploadedBy: "user_demo2",
      uploadedByName: "Priya Patel",
      fileName: "organic_chem.pdf",
      fileSize: 5120000,
      visibility: "public",
      rating: 4.9,
      downloads: 567,
      createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    },
    {
      id: "doc3",
      title: "Calculus Made Easy - IIT JEE Prep",
      description: "Step-by-step calculus problems with detailed solutions for competitive exams.",
      category: "books",
      subject: "Mathematics",
      uploadedBy: "user_demo",
      uploadedByName: "Rahul Sharma",
      fileName: "calculus_jee.pdf",
      fileSize: 8192000,
      visibility: "public",
      rating: 4.8,
      downloads: 892,
      createdAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
    },
    {
      id: "doc4",
      title: "Research Paper: Quantum Computing",
      description: "Published research paper on quantum computing applications in cryptography.",
      category: "papers",
      subject: "Computer Science",
      uploadedBy: "user_demo3",
      uploadedByName: "Amit Singh",
      fileName: "quantum_computing.pdf",
      fileSize: 1024000,
      visibility: "public",
      rating: 4.5,
      downloads: 123,
      createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    },
    {
      id: "doc5",
      title: "Biology Cell Structure Notes",
      description: "Detailed notes on cell biology, organelles, and cellular processes.",
      category: "notes",
      subject: "Biology",
      uploadedBy: "user_demo2",
      uploadedByName: "Priya Patel",
      fileName: "cell_biology.pdf",
      fileSize: 3072000,
      visibility: "public",
      rating: 4.6,
      downloads: 445,
      createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
    },
    {
      id: "doc6",
      title: "English Literature - Shakespeare Analysis",
      description: "Critical analysis of Shakespeare's major works with essay examples.",
      category: "notes",
      subject: "English",
      uploadedBy: "user_demo3",
      uploadedByName: "Amit Singh",
      fileName: "shakespeare.pdf",
      fileSize: 1536000,
      visibility: "public",
      rating: 4.3,
      downloads: 178,
      createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
    },
  ];

  sampleDocs.forEach((doc) => documents.set(doc.id, doc));

  // Sample groups
  const sampleGroups: LocalGroup[] = [
    {
      id: "group1",
      name: "JEE Physics Warriors",
      description: "Study group for IIT-JEE Physics preparation. Daily practice problems and discussions.",
      createdBy: "user_demo",
      createdByName: "Rahul Sharma",
      members: ["user_demo", "user_demo2"],
      memberNames: ["Rahul Sharma", "Priya Patel"],
      memberCount: 47,
      isPublic: true,
      subject: "Physics",
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      lastActivity: new Date(Date.now() - 2 * 60 * 60 * 1000),
    },
    {
      id: "group2",
      name: "Organic Chemistry Study Circle",
      description: "Master organic chemistry together! Share notes, doubt-solving and tips.",
      createdBy: "user_demo2",
      createdByName: "Priya Patel",
      members: ["user_demo2", "user_demo3"],
      memberNames: ["Priya Patel", "Amit Singh"],
      memberCount: 32,
      isPublic: true,
      subject: "Chemistry",
      createdAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
      lastActivity: new Date(Date.now() - 30 * 60 * 1000),
    },
    {
      id: "group3",
      name: "Mathematics Problem Solvers",
      description: "Crack tough math problems together. JEE, NEET, Olympiad level discussions.",
      createdBy: "user_demo3",
      createdByName: "Amit Singh",
      members: ["user_demo", "user_demo2", "user_demo3"],
      memberNames: ["Rahul Sharma", "Priya Patel", "Amit Singh"],
      memberCount: 89,
      isPublic: true,
      subject: "Mathematics",
      createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
      lastActivity: new Date(Date.now() - 10 * 60 * 1000),
    },
  ];

  sampleGroups.forEach((g) => groups.set(g.id, g));

  // Sample messages
  messages.set("group1", [
    {
      id: "msg1",
      groupId: "group1",
      senderId: "user_demo",
      senderName: "Rahul Sharma",
      text: "Hey everyone! Today's topic: Rotational Dynamics. Who's solved Problem Set 3?",
      timestamp: new Date(Date.now() - 3 * 60 * 60 * 1000),
      type: "text",
    },
    {
      id: "msg2",
      groupId: "group1",
      senderId: "user_demo2",
      senderName: "Priya Patel",
      text: "I solved it! Q4 was tricky - moment of inertia calculation. I'll share my solution.",
      timestamp: new Date(Date.now() - 2.5 * 60 * 60 * 1000),
      type: "text",
    },
    {
      id: "msg3",
      groupId: "group1",
      senderId: "user_demo",
      senderName: "Rahul Sharma",
      text: "Please do! Also tomorrow we cover Waves - check the shared notes in library.",
      timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000),
      type: "text",
    },
  ]);

  messages.set("group2", [
    {
      id: "msg4",
      groupId: "group2",
      senderId: "user_demo2",
      senderName: "Priya Patel",
      text: "SN1 vs SN2 reactions - anyone have a good mnemonic to remember the conditions?",
      timestamp: new Date(Date.now() - 1 * 60 * 60 * 1000),
      type: "text",
    },
    {
      id: "msg5",
      groupId: "group2",
      senderId: "user_demo3",
      senderName: "Amit Singh",
      text: "STOP for SN2: Strong nucleophile, Tertiary substrate, Opposite face attack, Primary preferred! 😄",
      timestamp: new Date(Date.now() - 30 * 60 * 1000),
      type: "text",
    },
  ]);

  messages.set("group3", [
    {
      id: "msg6",
      groupId: "group3",
      senderId: "user_demo3",
      senderName: "Amit Singh",
      text: "New problem posted! Integration by parts - JEE Advanced 2023 Q12. Try it!",
      timestamp: new Date(Date.now() - 20 * 60 * 1000),
      type: "text",
    },
    {
      id: "msg7",
      groupId: "group3",
      senderId: "user_demo",
      senderName: "Rahul Sharma",
      text: "Got it in 8 minutes! Key insight is substitution first before parts.",
      timestamp: new Date(Date.now() - 10 * 60 * 1000),
      type: "text",
    },
  ]);
};

seedData();

// Auth functions
export const onAuthStateChanged = (callback: (user: LocalUser | null) => void) => {
  authListeners.push(callback);
  // Immediately call with current state
  callback(currentUser);
  return () => {
    authListeners = authListeners.filter((l) => l !== callback);
  };
};

const notifyAuthListeners = (user: LocalUser | null) => {
  authListeners.forEach((l) => l(user));
};

export const signInAsGuest = async (): Promise<LocalUser> => {
  const uid = `guest_${Date.now()}`;
  const user: LocalUser = {
    uid,
    displayName: "Guest Student",
    email: "guest@studyhub.app",
    isAnonymous: true,
    documentsUploaded: 0,
    groupsJoined: 0,
    createdAt: new Date(),
  };
  users.set(uid, user);
  currentUser = user;
  notifyAuthListeners(user);
  return user;
};

export const signInWithGoogle = async (): Promise<LocalUser> => {
  // Simulates Google sign-in with a demo account
  const uid = `google_${Date.now()}`;
  const user: LocalUser = {
    uid,
    displayName: "Demo Student",
    email: "demo@gmail.com",
    photoURL: undefined,
    isAnonymous: false,
    bio: "Passionate about learning and sharing knowledge!",
    documentsUploaded: 0,
    groupsJoined: 0,
    createdAt: new Date(),
  };
  users.set(uid, user);
  currentUser = user;
  notifyAuthListeners(user);
  return user;
};

export const signOut = async () => {
  currentUser = null;
  notifyAuthListeners(null);
};

export const getCurrentUser = () => currentUser;

// Document functions
export const getPublicDocuments = (): LocalDocument[] => {
  return Array.from(documents.values())
    .filter((d) => d.visibility === "public")
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
};

export const getUserDocuments = (uid: string): LocalDocument[] => {
  return Array.from(documents.values())
    .filter((d) => d.uploadedBy === uid)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
};

export const getDocumentById = (id: string): LocalDocument | null => {
  return documents.get(id) || null;
};

export const searchDocuments = (query: string): LocalDocument[] => {
  const q = query.toLowerCase();
  return Array.from(documents.values())
    .filter(
      (d) =>
        d.visibility === "public" &&
        (d.title.toLowerCase().includes(q) ||
          d.description.toLowerCase().includes(q) ||
          d.subject.toLowerCase().includes(q))
    )
    .sort((a, b) => b.downloads - a.downloads);
};

export const addDocument = (doc: Omit<LocalDocument, "id" | "createdAt">): string => {
  const id = `doc_${Date.now()}`;
  const newDoc: LocalDocument = {
    ...doc,
    id,
    createdAt: new Date(),
  };
  documents.set(id, newDoc);

  // Update user's document count
  if (currentUser) {
    currentUser.documentsUploaded++;
    users.set(currentUser.uid, currentUser);
  }

  return id;
};

export const incrementDownloads = (docId: string) => {
  const doc = documents.get(docId);
  if (doc) {
    doc.downloads++;
    documents.set(docId, doc);
  }
};

// Group functions
export const getAllGroups = (): LocalGroup[] => {
  return Array.from(groups.values()).sort(
    (a, b) => b.lastActivity.getTime() - a.lastActivity.getTime()
  );
};

export const getUserGroups = (uid: string): LocalGroup[] => {
  return Array.from(groups.values())
    .filter((g) => g.members.includes(uid))
    .sort((a, b) => b.lastActivity.getTime() - a.lastActivity.getTime());
};

export const getGroupById = (id: string): LocalGroup | null => {
  return groups.get(id) || null;
};

export const createGroup = (
  groupData: Omit<LocalGroup, "id" | "createdAt" | "lastActivity" | "memberCount">
): string => {
  const id = `group_${Date.now()}`;
  const newGroup: LocalGroup = {
    ...groupData,
    id,
    memberCount: groupData.members.length,
    createdAt: new Date(),
    lastActivity: new Date(),
  };
  groups.set(id, newGroup);

  if (currentUser) {
    currentUser.groupsJoined++;
    users.set(currentUser.uid, currentUser);
  }

  return id;
};

export const joinGroup = (groupId: string, userId: string, userName: string): boolean => {
  const group = groups.get(groupId);
  if (!group) return false;
  if (group.members.includes(userId)) return true;

  group.members.push(userId);
  group.memberNames.push(userName);
  group.memberCount++;
  group.lastActivity = new Date();
  groups.set(groupId, group);

  if (currentUser) {
    currentUser.groupsJoined++;
    users.set(currentUser.uid, currentUser);
  }

  return true;
};

export const leaveGroup = (groupId: string, userId: string): boolean => {
  const group = groups.get(groupId);
  if (!group) return false;

  const idx = group.members.indexOf(userId);
  if (idx === -1) return false;

  group.members.splice(idx, 1);
  group.memberNames.splice(idx, 1);
  group.memberCount = Math.max(0, group.memberCount - 1);
  groups.set(groupId, group);

  if (currentUser) {
    currentUser.groupsJoined = Math.max(0, currentUser.groupsJoined - 1);
    users.set(currentUser.uid, currentUser);
  }

  return true;
};

// Message functions
export const getGroupMessages = (groupId: string): LocalMessage[] => {
  return messages.get(groupId) || [];
};

export const sendMessage = (
  groupId: string,
  msg: Omit<LocalMessage, "id" | "timestamp">
): LocalMessage => {
  const newMsg: LocalMessage = {
    ...msg,
    id: `msg_${Date.now()}_${Math.random()}`,
    timestamp: new Date(),
  };

  const existing = messages.get(groupId) || [];
  existing.push(newMsg);
  messages.set(groupId, existing);

  // Update group's last activity
  const group = groups.get(groupId);
  if (group) {
    group.lastActivity = new Date();
    groups.set(groupId, group);
  }

  return newMsg;
};

// User functions
export const updateUserProfile = (uid: string, data: Partial<LocalUser>) => {
  const user = users.get(uid);
  if (user) {
    Object.assign(user, data);
    users.set(uid, user);
    if (currentUser?.uid === uid) {
      Object.assign(currentUser, data);
    }
  }
};

export const formatTimeAgo = (date: Date): string => {
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
};

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
