import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";
import * as db from "./db";
import { storagePut } from "./storage";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  // ============ DOCUMENTS / LIBRARY ============
  documents: router({
    // Get public documents with pagination
    getPublic: publicProcedure
      .input(z.object({ limit: z.number().default(20), offset: z.number().default(0) }))
      .query(({ input }) => db.getPublicDocuments(input.limit, input.offset)),

    // Search documents
    search: publicProcedure
      .input(z.object({ query: z.string(), limit: z.number().default(20) }))
      .query(({ input }) => db.searchDocuments(input.query, input.limit)),

    // Get document by ID
    getById: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(({ input }) => db.getDocumentById(input.id)),

    // Get user's documents
    getUserDocuments: protectedProcedure.query(({ ctx }) => db.getUserDocuments(ctx.user.id)),

    // Upload document
    upload: protectedProcedure
      .input(z.object({
        title: z.string().min(1).max(255),
        description: z.string().optional(),
        category: z.enum(["notes", "books", "papers"]),
        subject: z.string().optional(),
        fileBuffer: z.string(), // base64 encoded
        fileName: z.string(),
        mimeType: z.string(),
        visibility: z.enum(["public", "private", "workspace"]).default("public"),
        workspaceId: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        try {
          // Decode base64 to buffer
          const buffer = Buffer.from(input.fileBuffer, "base64");
          const fileKey = `documents/${ctx.user.id}/${Date.now()}-${input.fileName}`;
          
          // Upload to S3
          const { url } = await storagePut(fileKey, buffer, input.mimeType);
          
          // Create document record
          const docId = await db.createDocument({
            userId: ctx.user.id,
            title: input.title,
            description: input.description,
            category: input.category,
            subject: input.subject,
            fileUrl: url,
            fileSize: buffer.length,
            mimeType: input.mimeType,
            visibility: input.visibility,
            workspaceId: input.workspaceId,
          });
          
          return { success: true, documentId: docId, fileUrl: url };
        } catch (error) {
          console.error("Document upload error:", error);
          throw new Error("Failed to upload document");
        }
      }),
  }),

  // ============ DOCUMENT RATINGS ============
  ratings: router({
    // Rate a document
    rate: protectedProcedure
      .input(z.object({
        documentId: z.number(),
        rating: z.number().min(1).max(5),
        comment: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => 
        db.rateDocument({
          documentId: input.documentId,
          userId: ctx.user.id,
          rating: input.rating,
          comment: input.comment,
        })
      ),

    // Get ratings for a document
    getDocumentRatings: publicProcedure
      .input(z.object({ documentId: z.number() }))
      .query(({ input }) => db.getDocumentRatings(input.documentId)),
  }),

  // ============ CHAT & MESSAGING ============
  chat: router({
    // Get or create conversation
    getOrCreateConversation: protectedProcedure
      .input(z.object({ otherUserId: z.number() }))
      .mutation(({ ctx, input }) => 
        db.getOrCreateConversation(ctx.user.id, input.otherUserId)
      ),

    // Get user's conversations
    getConversations: protectedProcedure.query(({ ctx }) => 
      db.getUserConversations(ctx.user.id)
    ),

    // Get messages in conversation
    getMessages: protectedProcedure
      .input(z.object({ conversationId: z.number(), limit: z.number().default(50) }))
      .query(({ input }) => db.getConversationMessages(input.conversationId, input.limit)),

    // Send message
    sendMessage: protectedProcedure
      .input(z.object({
        conversationId: z.number(),
        content: z.string().min(1),
      }))
      .mutation(({ ctx, input }) => 
        db.createMessage({
          conversationId: input.conversationId,
          senderId: ctx.user.id,
          content: input.content,
        })
      ),
  }),

  // ============ WORKSPACES ============
  workspaces: router({
    // Create workspace
    create: protectedProcedure
      .input(z.object({
        name: z.string().min(1).max(255),
        description: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => 
        db.createWorkspace({
          creatorId: ctx.user.id,
          name: input.name,
          description: input.description,
        })
      ),

    // Get user's workspaces
    getUserWorkspaces: protectedProcedure.query(({ ctx }) => 
      db.getUserWorkspaces(ctx.user.id)
    ),

    // Get workspace by ID
    getById: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(({ input }) => db.getWorkspaceById(input.id)),

    // Add member to workspace
    addMember: protectedProcedure
      .input(z.object({
        workspaceId: z.number(),
        userId: z.number(),
      }))
      .mutation(({ input }) => 
        db.addWorkspaceMember({
          workspaceId: input.workspaceId,
          userId: input.userId,
        })
      ),

    // Get workspace members
    getMembers: protectedProcedure
      .input(z.object({ workspaceId: z.number() }))
      .query(({ input }) => db.getWorkspaceMembers(input.workspaceId)),
  }),

  // ============ GROUPS (CLANS) ============
  groups: router({
    // Create group
    create: protectedProcedure
      .input(z.object({
        workspaceId: z.number(),
        name: z.string().min(1).max(255),
        description: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => 
        db.createGroup({
          workspaceId: input.workspaceId,
          creatorId: ctx.user.id,
          name: input.name,
          description: input.description,
        })
      ),

    // Get workspace groups
    getWorkspaceGroups: protectedProcedure
      .input(z.object({ workspaceId: z.number() }))
      .query(({ input }) => db.getWorkspaceGroups(input.workspaceId)),

    // Get group by ID
    getById: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(({ input }) => db.getGroupById(input.id)),

    // Add member to group
    addMember: protectedProcedure
      .input(z.object({
        groupId: z.number(),
        userId: z.number(),
      }))
      .mutation(({ input }) => 
        db.addGroupMember({
          groupId: input.groupId,
          userId: input.userId,
        })
      ),

    // Get group members
    getMembers: protectedProcedure
      .input(z.object({ groupId: z.number() }))
      .query(({ input }) => db.getGroupMembers(input.groupId)),

    // Get group messages
    getMessages: protectedProcedure
      .input(z.object({ groupId: z.number(), limit: z.number().default(50) }))
      .query(({ input }) => db.getGroupMessages(input.groupId, input.limit)),

    // Send group message
    sendMessage: protectedProcedure
      .input(z.object({
        groupId: z.number(),
        content: z.string().min(1),
      }))
      .mutation(({ ctx, input }) => 
        db.createGroupMessage({
          groupId: input.groupId,
          senderId: ctx.user.id,
          content: input.content,
        })
      ),
  }),

  // ============ USER PROFILES ============
  profiles: router({
    // Create user profile
    createProfile: protectedProcedure
      .input(z.object({
        bio: z.string().optional(),
        avatar: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => 
        db.createUserProfile({
          userId: ctx.user.id,
          bio: input.bio,
          avatar: input.avatar,
        })
      ),

    // Get user profile
    getProfile: protectedProcedure
      .input(z.object({ userId: z.number() }))
      .query(({ input }) => db.getUserProfile(input.userId)),
  }),
});

export type AppRouter = typeof appRouter;
