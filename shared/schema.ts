import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// A user/profile who has joined the network
export const profiles = sqliteTable("profiles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  organization: text("organization"),
  title: text("title"),
  inviteCode: text("invite_code").notNull().default(""),
  privacyTier: text("privacy_tier").notNull().default("private"), // private | semi | public
  points: integer("points").notNull().default(0),
  createdAt: text("created_at").notNull().default(new Date().toISOString()),
});

// A contact relationship: profile A knows person B
export const contacts = sqliteTable("contacts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  profileId: integer("profile_id").notNull(),
  contactName: text("contact_name").notNull(),
  contactEmail: text("contact_email"),
  contactOrg: text("contact_org"),
  contactTitle: text("contact_title"),
  strength: integer("strength").notNull().default(3), // 1-5 scale
});

// Invite links
export const invites = sqliteTable("invites", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  fromProfileId: integer("from_profile_id").notNull(),
  toName: text("to_name").notNull(),
  toEmail: text("to_email"),
  code: text("code").notNull().unique(),
  used: integer("used").notNull().default(0),
  createdAt: text("created_at").notNull().default(new Date().toISOString()),
});

// Introduction requests — when a searcher wants to reach someone through a member
export const introRequests = sqliteTable("intro_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  fromProfileId: integer("from_profile_id").notNull(),   // searcher
  viaProfileId: integer("via_profile_id").notNull(),     // member who holds the contact
  targetName: text("target_name").notNull(),             // who searcher wants to reach
  targetEmail: text("target_email"),
  message: text("message"),
  status: text("status").notNull().default("pending"),   // pending | approved | declined | completed
  createdAt: text("created_at").notNull().default(new Date().toISOString()),
  resolvedAt: text("resolved_at"),
});

// Points ledger — every points event logged here
export const pointsLedger = sqliteTable("points_ledger", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  profileId: integer("profile_id").notNull(),
  action: text("action").notNull(),       // join | upload_200 | upload_400 | intro_made | intro_completed | invite_joined | intro_accepted | review_received | path_used
  points: integer("points").notNull(),
  note: text("note"),
  createdAt: text("created_at").notNull().default(new Date().toISOString()),
});

// Point values — single source of truth
export const POINT_VALUES = {
  join:              50,
  upload_400:        50,  // bonus on top of join (total 100 for 400+ contacts)
  intro_made:        25,
  intro_completed:   50,
  invite_joined:     30,
  intro_accepted:    10,
  review_received:   20,
  path_used:          5,
} as const;

// Reputation tiers
export const REPUTATION_TIERS = [
  { min: 0,    max: 99,   title: "Member",              benefit: "Basic search access" },
  { min: 100,  max: 299,  title: "Connector",           benefit: "Priority in introduction requests" },
  { min: 300,  max: 599,  title: "Bridge Builder",      benefit: "Your intro requests answered 2× faster" },
  { min: 600,  max: 999,  title: "Network Leader",      benefit: "Members notified when you need help" },
  { min: 1000, max: Infinity, title: "Founding Ambassador", benefit: "Highest priority · Community badge · First access to new features" },
] as const;

export function getReputationTier(points: number) {
  return REPUTATION_TIERS.find(t => points >= t.min && points <= t.max) ?? REPUTATION_TIERS[0];
}

// Schemas
export const insertProfileSchema = createInsertSchema(profiles).omit({ id: true, createdAt: true, inviteCode: true, points: true });
export const insertContactSchema = createInsertSchema(contacts).omit({ id: true });
export const insertInviteSchema = createInsertSchema(invites).omit({ id: true, createdAt: true, used: true });
export const insertIntroRequestSchema = createInsertSchema(introRequests).omit({ id: true, createdAt: true, resolvedAt: true, status: true });

// Types
export type Profile = typeof profiles.$inferSelect;
export type InsertProfile = z.infer<typeof insertProfileSchema>;
export type Contact = typeof contacts.$inferSelect;
export type InsertContact = z.infer<typeof insertContactSchema>;
export type Invite = typeof invites.$inferSelect;
export type InsertInvite = z.infer<typeof insertInviteSchema>;
export type IntroRequest = typeof introRequests.$inferSelect;
export type PointsEntry = typeof pointsLedger.$inferSelect;
