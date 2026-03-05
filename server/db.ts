import { eq, and, desc, like, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, documents, InsertDocument, Document, conversations, InsertConversation, messages, InsertMessage, workspaces, InsertWorkspace, workspaceMembers, InsertWorkspaceMember, groups, InsertGroup, groupMembers, InsertGroupMember, groupMessages, InsertGroupMessage, documentRatings, InsertDocumentRating, userProfiles, InsertUserProfile } from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// ============ DOCUMENTS ============
export async function getPublicDocuments(limit: number = 20, offset: number = 0) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(documents)
    .where(eq(documents.visibility, "public"))
    .orderBy(desc(documents.createdAt))
    .limit(limit)
    .offset(offset);
}

export async function searchDocuments(query: string, limit: number = 20) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(documents)
    .where(and(eq(documents.visibility, "public"), like(documents.title, `%${query}%`)))
    .orderBy(desc(documents.createdAt))
    .limit(limit);
}

export async function createDocument(data: InsertDocument) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(documents).values(data);
  return (result as any).insertId || 0;
}

export async function getDocumentById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(documents).where(eq(documents.id, id)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function getUserDocuments(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(documents).where(eq(documents.userId, userId)).orderBy(desc(documents.createdAt));
}

// ============ DOCUMENT RATINGS ============
export async function rateDocument(data: InsertDocumentRating) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.insert(documentRatings).values(data);
}

export async function getDocumentRatings(documentId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(documentRatings).where(eq(documentRatings.documentId, documentId));
}

// ============ CONVERSATIONS & MESSAGES ============
export async function getOrCreateConversation(userId1: number, userId2: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const [user1, user2] = userId1 < userId2 ? [userId1, userId2] : [userId2, userId1];
  
  const existing = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.participant1Id, user1), eq(conversations.participant2Id, user2)))
    .limit(1);
  
  if (existing.length > 0) return existing[0];
  
  const result = await db.insert(conversations).values({
    participant1Id: user1,
    participant2Id: user2,
  });
  
  const conversationId = (result as any).insertId || 0;
  return { id: conversationId, participant1Id: user1, participant2Id: user2, lastMessageAt: new Date(), createdAt: new Date() };
}

export async function getUserConversations(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(conversations)
    .where(or(eq(conversations.participant1Id, userId), eq(conversations.participant2Id, userId)))
    .orderBy(desc(conversations.lastMessageAt));
}

export async function getConversationMessages(conversationId: number, limit: number = 50) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(desc(messages.createdAt))
    .limit(limit);
}

export async function createMessage(data: InsertMessage) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.insert(messages).values(data);
}

// ============ WORKSPACES ============
export async function createWorkspace(data: InsertWorkspace) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(workspaces).values(data);
  
  const workspaceId = (result as any).insertId || 0;
  
  // Add creator as member
  await db.insert(workspaceMembers).values({
    workspaceId: workspaceId,
    userId: data.creatorId,
    role: "admin",
  });
  
  return workspaceId;
}

export async function getUserWorkspaces(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(workspaces)
    .where(eq(workspaces.creatorId, userId))
    .orderBy(desc(workspaces.createdAt));
}

export async function getWorkspaceById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(workspaces).where(eq(workspaces.id, id)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function addWorkspaceMember(data: InsertWorkspaceMember) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.insert(workspaceMembers).values(data);
}

export async function getWorkspaceMembers(workspaceId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(workspaceMembers).where(eq(workspaceMembers.workspaceId, workspaceId));
}

// ============ GROUPS ============
export async function createGroup(data: InsertGroup) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(groups).values(data);
  
  const groupId = (result as any).insertId || 0;
  
  // Add creator as member
  await db.insert(groupMembers).values({
    groupId: groupId,
    userId: data.creatorId,
    role: "admin",
  });
  
  return groupId;
}

export async function getWorkspaceGroups(workspaceId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(groups).where(eq(groups.workspaceId, workspaceId)).orderBy(desc(groups.createdAt));
}

export async function getGroupById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(groups).where(eq(groups.id, id)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function addGroupMember(data: InsertGroupMember) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.insert(groupMembers).values(data);
}

export async function getGroupMembers(groupId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(groupMembers).where(eq(groupMembers.groupId, groupId));
}

export async function getGroupMessages(groupId: number, limit: number = 50) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(groupMessages)
    .where(eq(groupMessages.groupId, groupId))
    .orderBy(desc(groupMessages.createdAt))
    .limit(limit);
}

export async function createGroupMessage(data: InsertGroupMessage) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.insert(groupMessages).values(data);
}

// ============ USER PROFILES ============
export async function createUserProfile(data: InsertUserProfile) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.insert(userProfiles).values(data);
}

export async function getUserProfile(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1);
  return result.length > 0 ? result[0] : null;
}


