import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { eq, like, or } from "drizzle-orm";
import {
  profiles, contacts, invites, introRequests, pointsLedger,
  POINT_VALUES, getReputationTier,
  type Profile, type InsertProfile,
  type Contact, type InsertContact,
  type Invite, type InsertInvite,
  type IntroRequest,
} from "@shared/schema";

const sqlite = new Database("sixdegrees.db");
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

const db = drizzle(sqlite);

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    organization TEXT,
    title TEXT,
    invite_code TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id INTEGER NOT NULL,
    contact_name TEXT NOT NULL,
    contact_email TEXT,
    contact_org TEXT,
    contact_title TEXT,
    strength INTEGER NOT NULL DEFAULT 3
  );
  CREATE TABLE IF NOT EXISTS invites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_profile_id INTEGER NOT NULL,
    to_name TEXT NOT NULL,
    to_email TEXT,
    code TEXT NOT NULL UNIQUE,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS intro_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_profile_id INTEGER NOT NULL,
    via_profile_id INTEGER NOT NULL,
    target_name TEXT NOT NULL,
    target_email TEXT,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    resolved_at TEXT
  );
  CREATE TABLE IF NOT EXISTS points_ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    points INTEGER NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Safe ALTER — ignore if column already exists
const tryAlter = (sql: string) => { try { sqlite.exec(sql); } catch (_) {} };
tryAlter("ALTER TABLE contacts ADD COLUMN strength INTEGER NOT NULL DEFAULT 3;");
tryAlter("ALTER TABLE profiles ADD COLUMN invite_code TEXT NOT NULL DEFAULT '';");
tryAlter("ALTER TABLE profiles ADD COLUMN privacy_tier TEXT NOT NULL DEFAULT 'private';");
tryAlter("ALTER TABLE profiles ADD COLUMN points INTEGER NOT NULL DEFAULT 0;");

// dummy to satisfy old reference
const _oldAlterGuard = null;

export interface IStorage {
  createProfile(data: InsertProfile): Profile;
  getProfile(id: number): Profile | undefined;
  getProfileByEmail(email: string): Profile | undefined;
  getProfileByInviteCode(code: string): Profile | undefined;
  getAllProfiles(): Profile[];
  updateProfileInviteCode(id: number, code: string): void;
  createContacts(data: InsertContact[]): void;
  getContactsForProfile(profileId: number): Contact[];
  updateContactStrength(contactId: number, strength: number): void;
  deleteContact(contactId: number): void;
  createInvite(data: InsertInvite): Invite;
  getInviteByCode(code: string): Invite | undefined;
  getInvitesForProfile(profileId: number): Invite[];
  markInviteUsed(code: string): void;
  searchPeople(query: string): Array<{ name: string; email: string | null; org: string | null; source: string }>;
  findPath(startEmail: string, targetName: string): Array<{ name: string; strength: number }> | null;
  getNetworkGraph(): { nodes: Array<{ id: string; name: string; type: string; org?: string }>; links: Array<{ source: string; target: string; strength: number }> };
  getStats(): { profiles: number; connections: number; invites: number };
}

function generateCode(): string {
  return Math.random().toString(36).substring(2, 10).toUpperCase();
}

export class Storage implements IStorage {
  createProfile(data: InsertProfile): Profile {
    const inviteCode = generateCode();
    const result = db.insert(profiles).values({ ...data, inviteCode }).returning().get()!;
    return result;
  }

  getProfile(id: number): Profile | undefined {
    return db.select().from(profiles).where(eq(profiles.id, id)).get();
  }

  getProfileByEmail(email: string): Profile | undefined {
    return db.select().from(profiles).where(eq(profiles.email, email.toLowerCase())).get();
  }

  getProfileByInviteCode(code: string): Profile | undefined {
    return db.select().from(profiles).where(eq(profiles.inviteCode, code)).get();
  }

  getAllProfiles(): Profile[] {
    return db.select().from(profiles).all();
  }

  updateProfileInviteCode(id: number, code: string): void {
    db.update(profiles).set({ inviteCode: code }).where(eq(profiles.id, id)).run();
  }

  createContacts(data: InsertContact[]): void {
    if (data.length === 0) return;
    for (const c of data) {
      // Deduplicate: skip if same profileId + contactName already exists
      const existing = db.select().from(contacts)
        .where(eq(contacts.profileId, c.profileId))
        .all()
        .find(x => x.contactName.toLowerCase() === c.contactName.toLowerCase());
      if (!existing) {
        db.insert(contacts).values(c).run();
      }
    }
  }

  getContactsForProfile(profileId: number): Contact[] {
    return db.select().from(contacts).where(eq(contacts.profileId, profileId)).all();
  }

  updateContactStrength(contactId: number, strength: number): void {
    db.update(contacts).set({ strength }).where(eq(contacts.id, contactId)).run();
  }

  deleteContact(contactId: number): void {
    db.delete(contacts).where(eq(contacts.id, contactId)).run();
  }

  createInvite(data: InsertInvite): Invite {
    const code = generateCode();
    return db.insert(invites).values({ ...data, code }).returning().get()!;
  }

  getInviteByCode(code: string): Invite | undefined {
    return db.select().from(invites).where(eq(invites.code, code)).get();
  }

  getInvitesForProfile(profileId: number): Invite[] {
    return db.select().from(invites).where(eq(invites.fromProfileId, profileId)).all();
  }

  markInviteUsed(code: string): void {
    db.update(invites).set({ used: 1 }).where(eq(invites.code, code)).run();
  }

  searchPeople(query: string): Array<{ name: string; email: string | null; org: string | null; source: string }> {
    const q = `%${query}%`;
    const profileResults = db.select().from(profiles)
      .where(or(like(profiles.name, q), like(profiles.email, q), like(profiles.organization, q)))
      .all()
      .map(p => ({ name: p.name, email: p.email, org: p.organization ?? null, source: "member" }));

    const contactResults = db.select().from(contacts)
      .where(or(like(contacts.contactName, q), like(contacts.contactEmail, q), like(contacts.contactOrg, q)))
      .all()
      .map(c => ({ name: c.contactName, email: c.contactEmail ?? null, org: c.contactOrg ?? null, source: "contact" }));

    const seen = new Set<string>();
    const merged: Array<{ name: string; email: string | null; org: string | null; source: string }> = [];
    for (const r of [...profileResults, ...contactResults]) {
      const key = r.name.toLowerCase();
      if (!seen.has(key)) { seen.add(key); merged.push(r); }
    }
    return merged.slice(0, 20);
  }

  // BFS with strength-awareness: favors higher-strength links
  findPath(startEmail: string, targetName: string): Array<{ name: string; strength: number }> | null {
    const allProfiles = db.select().from(profiles).all();
    const allContacts = db.select().from(contacts).all();

    const emailToProfile = new Map<string, Profile>();
    for (const p of allProfiles) emailToProfile.set(p.email.toLowerCase(), p);

    const profileContactMap = new Map<number, Contact[]>();
    for (const c of allContacts) {
      if (!profileContactMap.has(c.profileId)) profileContactMap.set(c.profileId, []);
      profileContactMap.get(c.profileId)!.push(c);
    }

    const startProfile = emailToProfile.get(startEmail.toLowerCase());
    if (!startProfile) return null;

    const targetLower = targetName.toLowerCase();
    const visited = new Set<string>();
    // queue: [profileEmail/nameKey, path of {name, strength}]
    const queue: Array<{ key: string; path: Array<{ name: string; strength: number }> }> = [];

    queue.push({ key: startProfile.email.toLowerCase(), path: [{ name: startProfile.name, strength: 5 }] });
    visited.add(startProfile.email.toLowerCase());

    while (queue.length > 0) {
      const { key, path } = queue.shift()!;
      if (path.length > 7) continue; // cap at 7 degrees

      const currentProfile = emailToProfile.get(key);
      if (!currentProfile) continue;

      const myContacts = profileContactMap.get(currentProfile.id) || [];
      // Sort by strength descending so BFS explores strong links first
      const sorted = [...myContacts].sort((a, b) => b.strength - a.strength);

      for (const contact of sorted) {
        const contactKey = contact.contactEmail?.toLowerCase() || `name:${contact.contactName.toLowerCase()}`;

        if (contact.contactName.toLowerCase().includes(targetLower) ||
          (contact.contactEmail && contact.contactEmail.toLowerCase().includes(targetLower))) {
          return [...path, { name: contact.contactName, strength: contact.strength }];
        }

        if (!visited.has(contactKey)) {
          visited.add(contactKey);
          const nextPath = [...path, { name: contact.contactName, strength: contact.strength }];
          if (contact.contactEmail) {
            const linked = emailToProfile.get(contact.contactEmail.toLowerCase());
            if (linked) queue.push({ key: linked.email.toLowerCase(), path: nextPath });
          }
        }
      }
    }
    return null;
  }

  getNetworkGraph(): { nodes: Array<{ id: string; name: string; type: string; org?: string }>; links: Array<{ source: string; target: string; strength: number }> } {
    const allProfiles = db.select().from(profiles).all();
    const allContacts = db.select().from(contacts).all();

    const nodes: Array<{ id: string; name: string; type: string; org?: string }> = [];
    const links: Array<{ source: string; target: string; strength: number }> = [];
    const nodeIds = new Set<string>();

    for (const p of allProfiles) {
      const id = `profile:${p.email}`;
      nodes.push({ id, name: p.name, type: "member", org: p.organization ?? undefined });
      nodeIds.add(id);
    }

    const emailToProfile = new Map<string, Profile>();
    for (const p of allProfiles) emailToProfile.set(p.email.toLowerCase(), p);

    for (const c of allContacts) {
      const ownerProfile = allProfiles.find(p => p.id === c.profileId);
      if (!ownerProfile) continue;
      const sourceId = `profile:${ownerProfile.email}`;

      let targetId: string;
      if (c.contactEmail && emailToProfile.has(c.contactEmail.toLowerCase())) {
        targetId = `profile:${c.contactEmail.toLowerCase()}`;
      } else {
        targetId = `contact:${c.contactName.toLowerCase()}`;
        if (!nodeIds.has(targetId)) {
          nodes.push({ id: targetId, name: c.contactName, type: "contact", org: c.contactOrg ?? undefined });
          nodeIds.add(targetId);
        }
      }

      // Avoid duplicate links
      const linkKey = [sourceId, targetId].sort().join("--");
      if (!links.find(l => [l.source, l.target].sort().join("--") === linkKey)) {
        links.push({ source: sourceId, target: targetId, strength: c.strength });
      }
    }

    return { nodes, links };
  }

  getStats() {
    const totalMembers = db.select().from(profiles).all().length;
    const totalConnections = db.select().from(contacts).all().length;
    const totalInvites = db.select().from(invites).all().length;

    // Milestone thresholds and labels
    const milestones = [
      { members: 100,    label: "Hub nodes unlocked",                 detail: "Top politicians, A-list celebrities, major CEOs reachable via gatekeepers" },
      { members: 1000,   label: "Celebrities & politicians",           detail: "All national celebrities, senators, Fortune 500 CEOs, major athletes" },
      { members: 5000,   label: "Business leaders nationwide",         detail: "Any Fortune 1000 exec, most actors & athletes, regional executives" },
      { members: 10000,  label: "Any professional in any U.S. city",   detail: "Full professional network coverage — lawyers, doctors, engineers, founders" },
      { members: 50000,  label: "Near-complete professional coverage",  detail: "Any working professional in any U.S. city or industry" },
      { members: 100000, label: "95% of all Americans",                detail: "Stanley Milgram proved it with 296 letters — we proved it with 100,000 people" },
      { members: 500000, label: "Full U.S. coverage",                  detail: "Any American with any network presence is now findable — six degrees proved" },
    ];

    // Find current milestone (last crossed)
    const currentMilestone = [...milestones].reverse().find(m => totalMembers >= m.members) ?? null;
    // Find next milestone
    const nextMilestone = milestones.find(m => totalMembers < m.members) ?? null;
    const progressToNext = nextMilestone
      ? Math.min(100, Math.round((totalMembers / nextMilestone.members) * 100))
      : 100;

    return {
      profiles: totalMembers,
      connections: totalConnections,
      invites: totalInvites,
      milestones,
      currentMilestone,
      nextMilestone,
      progressToNext,
      goalMembers: 10000,
    };
  }

  // ── Points ────────────────────────────────────────────────
  awardPoints(profileId: number, action: keyof typeof POINT_VALUES, note?: string) {
    const pts = POINT_VALUES[action];
    db.insert(pointsLedger).values({ profileId, action, points: pts, note: note ?? null }).run();
    // Update profile total
    const profile = db.select().from(profiles).where(eq(profiles.id, profileId)).get();
    if (profile) {
      db.update(profiles).set({ points: (profile.points ?? 0) + pts }).where(eq(profiles.id, profileId)).run();
    }
    return pts;
  }

  getPointsHistory(profileId: number) {
    return db.select().from(pointsLedger).where(eq(pointsLedger.profileId, profileId)).all();
  }

  getLeaderboard(limit = 10) {
    return db.select().from(profiles).all()
      .sort((a, b) => (b.points ?? 0) - (a.points ?? 0))
      .slice(0, limit)
      .map(p => ({
        id: p.id,
        name: p.name,
        organization: p.organization,
        points: p.points ?? 0,
        tier: getReputationTier(p.points ?? 0),
      }));
  }

  // ── Introduction Requests ─────────────────────────────────
  createIntroRequest(data: { fromProfileId: number; viaProfileId: number; targetName: string; targetEmail?: string; message?: string }): IntroRequest {
    return db.insert(introRequests).values({
      fromProfileId: data.fromProfileId,
      viaProfileId: data.viaProfileId,
      targetName: data.targetName,
      targetEmail: data.targetEmail ?? null,
      message: data.message ?? null,
    }).returning().get()!;
  }

  getIntroRequestsForProfile(profileId: number) {
    // Returns requests where this member is the via-person (they need to act)
    return db.select().from(introRequests).where(eq(introRequests.viaProfileId, profileId)).all();
  }

  getIntroRequestsByRequester(profileId: number) {
    return db.select().from(introRequests).where(eq(introRequests.fromProfileId, profileId)).all();
  }

  resolveIntroRequest(requestId: number, status: "approved" | "declined" | "completed") {
    const req = db.select().from(introRequests).where(eq(introRequests.id, requestId)).get();
    if (!req) return null;
    db.update(introRequests)
      .set({ status, resolvedAt: new Date().toISOString() })
      .where(eq(introRequests.id, requestId))
      .run();
    // Award points
    if (status === "approved") {
      this.awardPoints(req.viaProfileId, "intro_accepted", `Accepted intro request #${requestId}`);
    }
    if (status === "completed") {
      this.awardPoints(req.viaProfileId, "intro_made", `Completed intro for request #${requestId}`);
      this.awardPoints(req.fromProfileId, "path_used", `Path completed via intro #${requestId}`);
    }
    return req;
  }
}

export const storage = new Storage();

// Extended stats with tracker data — appended
