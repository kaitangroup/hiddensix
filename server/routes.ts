import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { insertProfileSchema, getReputationTier, POINT_VALUES } from "@shared/schema";
import { z } from "zod";
import {
  sendWelcomeEmail,
  sendIntroRequestEmail,
  sendIntroAcceptedEmail,
  sendIntroMadeEmail,
  sendPointsAwardedEmail,
} from "./email";

export function registerRoutes(httpServer: Server, app: Express) {
  app.get("/api/stats", (_req, res) => res.json(storage.getStats()));

  app.get("/api/network-graph", (_req, res) => res.json(storage.getNetworkGraph()));

  // Create profile
  app.post("/api/profiles", (req, res) => {
    try {
      const parsed = insertProfileSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
      const existing = storage.getProfileByEmail(parsed.data.email);
      if (existing) return res.json(existing);
      const newProfile = storage.createProfile(parsed.data);
      // Award join points
      storage.awardPoints(newProfile.id, "join", "Joined SixLink");
      // Send welcome email (non-blocking)
      const totalMembers = storage.getStats().profiles;
      sendWelcomeEmail({
        memberEmail: newProfile.email,
        memberName: newProfile.name,
        memberId: newProfile.id,
        isFounding: totalMembers <= 1000,
      }).catch(e => console.error("Welcome email failed:", e));
      res.json(newProfile);
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  });

  // Upload contacts
  app.post("/api/profiles/:id/contacts", (req, res) => {
    try {
      const profileId = parseInt(req.params.id);
      const profile = storage.getProfile(profileId);
      if (!profile) return res.status(404).json({ error: "Profile not found" });

      const schema = z.array(z.object({
        contactName: z.string().min(1),
        contactEmail: z.string().optional().nullable(),
        contactOrg: z.string().optional().nullable(),
        contactTitle: z.string().optional().nullable(),
        strength: z.number().min(1).max(5).default(3),
      }));
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

      const data = parsed.data.map(c => ({
        profileId,
        contactName: c.contactName,
        contactEmail: c.contactEmail ?? null,
        contactOrg: c.contactOrg ?? null,
        contactTitle: c.contactTitle ?? null,
        strength: c.strength ?? 3,
      }));
      storage.createContacts(data);
      res.json({ success: true, count: data.length });
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  });

  // Get contacts for profile
  app.get("/api/profiles/:id/contacts", (req, res) => {
    const profileId = parseInt(req.params.id);
    res.json(storage.getContactsForProfile(profileId));
  });

  // Update contact strength
  app.patch("/api/contacts/:id/strength", (req, res) => {
    try {
      const contactId = parseInt(req.params.id);
      const { strength } = z.object({ strength: z.number().min(1).max(5) }).parse(req.body);
      storage.updateContactStrength(contactId, strength);
      res.json({ success: true });
    } catch (e: any) { res.status(400).json({ error: e.message }); }
  });

  // Delete contact
  app.delete("/api/contacts/:id", (req, res) => {
    storage.deleteContact(parseInt(req.params.id));
    res.json({ success: true });
  });

  // Create invite
  app.post("/api/profiles/:id/invites", (req, res) => {
    try {
      const profileId = parseInt(req.params.id);
      const profile = storage.getProfile(profileId);
      if (!profile) return res.status(404).json({ error: "Profile not found" });

      const schema = z.object({ toName: z.string().min(1), toEmail: z.string().optional() });
      const { toName, toEmail } = schema.parse(req.body);

      const invite = storage.createInvite({ fromProfileId: profileId, toName, toEmail: toEmail ?? null, code: "" });
      const baseUrl = process.env.SIXLINK_BASE_URL ?? "https://hiddensix.com";
      res.json({ ...invite, inviteUrl: `${baseUrl}/join?ref=${invite.code}` });
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  });

  // Get invites for profile
  app.get("/api/profiles/:id/invites", (req, res) => {
    res.json(storage.getInvitesForProfile(parseInt(req.params.id)));
  });

  // Resolve invite code
  app.get("/api/invite/:code", (req, res) => {
    const invite = storage.getInviteByCode(req.params.code);
    if (!invite) return res.status(404).json({ error: "Invite not found" });
    const from = storage.getProfile(invite.fromProfileId);
    res.json({ invite, from });
  });

  // Search
  app.get("/api/search", (req, res) => {
    const q = (req.query.q as string) || "";
    if (!q.trim()) return res.json([]);
    res.json(storage.searchPeople(q));
  });

  // Find path
  app.post("/api/find-path", (req, res) => {
    try {
      const { startEmail, targetName } = z.object({
        startEmail: z.string().email(),
        targetName: z.string().min(1),
      }).parse(req.body);
      const path = storage.findPath(startEmail, targetName);
      res.json({ path, degrees: path ? path.length - 1 : null });
    } catch (e: any) { res.status(400).json({ error: e.message }); }
  });

  // All profiles
  app.get("/api/profiles", (_req, res) => res.json(storage.getAllProfiles()));

  // Look up profile by email (for dashboard login)
  app.get("/api/profiles/by-email", (req, res) => {
    const email = (req.query.email as string || "").trim().toLowerCase();
    if (!email) return res.status(400).json({ error: "email required" });
    const profile = storage.getProfileByEmail(email);
    if (!profile) return res.status(404).json({ error: "No account found with that email" });
    res.json(profile);
  });

  // Get single profile
  app.get("/api/profiles/:id", (req, res) => {
    const profile = storage.getProfile(parseInt(req.params.id));
    if (!profile) return res.status(404).json({ error: "Not found" });
    res.json(profile);
  });

  // Update privacy tier
  app.patch("/api/profiles/:id/privacy", (req, res) => {
    try {
      const profileId = parseInt(req.params.id);
      const { privacyTier } = z.object({
        privacyTier: z.enum(["private", "semi", "public"]),
      }).parse(req.body);
      storage.updatePrivacyTier(profileId, privacyTier);
      res.json({ success: true });
    } catch (e: any) { res.status(400).json({ error: e.message }); }
  });

  // Seed demo
  app.post("/api/seed", (_req, res) => {
    try {
      const demos = [
        { name: "You (Demo User)", email: "demo@sixdegrees.app", organization: "SixLink Demo", title: "Member" },
        { name: "John Martinez", email: "john.martinez@example.com", organization: "Goldman Sachs", title: "Managing Director" },
        { name: "Sarah Chen", email: "sarah.chen@example.com", organization: "White House", title: "Senior Advisor" },
        { name: "Mike Johnson", email: "mike.j@example.com", organization: "Trump Organization", title: "Executive VP" },
      ];
      const ids: Record<string, number> = {};
      for (const p of demos) {
        const ex = storage.getProfileByEmail(p.email);
        ids[p.email] = ex ? ex.id : storage.createProfile(p).id;
      }

      storage.createContacts([
        { profileId: ids["demo@sixdegrees.app"], contactName: "John Martinez", contactEmail: "john.martinez@example.com", contactOrg: "Goldman Sachs", contactTitle: "MD", strength: 4 },
        { profileId: ids["demo@sixdegrees.app"], contactName: "Jane Smith", contactEmail: null, contactOrg: "NY Times", contactTitle: "Editor", strength: 3 },
        { profileId: ids["demo@sixdegrees.app"], contactName: "Bob Williams", contactEmail: null, contactOrg: "Local Bar", contactTitle: "Attorney", strength: 5 },
      ]);
      storage.createContacts([
        { profileId: ids["john.martinez@example.com"], contactName: "Sarah Chen", contactEmail: "sarah.chen@example.com", contactOrg: "White House", contactTitle: "Senior Advisor", strength: 4 },
        { profileId: ids["john.martinez@example.com"], contactName: "David Park", contactEmail: null, contactOrg: "JPMorgan", contactTitle: "VP", strength: 3 },
        { profileId: ids["john.martinez@example.com"], contactName: "Lisa Brown", contactEmail: null, contactOrg: "Fed Reserve", contactTitle: "Economist", strength: 2 },
      ]);
      storage.createContacts([
        { profileId: ids["sarah.chen@example.com"], contactName: "Mike Johnson", contactEmail: "mike.j@example.com", contactOrg: "Trump Organization", contactTitle: "Executive VP", strength: 5 },
        { profileId: ids["sarah.chen@example.com"], contactName: "Rachel Green", contactEmail: null, contactOrg: "State Dept", contactTitle: "Deputy Secretary", strength: 3 },
      ]);
      storage.createContacts([
        { profileId: ids["mike.j@example.com"], contactName: "Donald Trump", contactEmail: null, contactOrg: "US Government", contactTitle: "President", strength: 5 },
        { profileId: ids["mike.j@example.com"], contactName: "Ivanka Trump", contactEmail: null, contactOrg: "Trump Org", contactTitle: "Executive VP", strength: 4 },
      ]);

      res.json({ success: true, ids });
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  });

  // ── Points & Reputation ────────────────────────────────────
  app.get("/api/profiles/:id/points", (req, res) => {
    const profileId = parseInt(req.params.id);
    const profile = storage.getProfile(profileId);
    if (!profile) return res.status(404).json({ error: "Not found" });
    const history = storage.getPointsHistory(profileId);
    const { getReputationTier } = require("@shared/schema");
    res.json({
      points: profile.points ?? 0,
      tier: getReputationTier(profile.points ?? 0),
      history,
    });
  });

  app.get("/api/leaderboard", (_req, res) => {
    res.json(storage.getLeaderboard(20));
  });

  // ── Introduction Requests ──────────────────────────────────
  app.post("/api/intro-requests", (req, res) => {
    try {
      const schema = z.object({
        fromProfileId: z.number(),
        viaProfileId: z.number(),
        targetName: z.string().min(1),
        targetEmail: z.string().optional(),
        message: z.string().optional(),
      });
      const data = schema.parse(req.body);
      const request = storage.createIntroRequest(data);
      // Email the connector
      const connector = storage.getProfile(data.viaProfileId);
      const searcher  = storage.getProfile(data.fromProfileId);
      if (connector?.email && searcher) {
        sendIntroRequestEmail({
          connectorEmail: connector.email,
          connectorName:  connector.name,
          searcherName:   searcher.name,
          targetName:     data.targetName,
          message:        data.message ?? "No message provided.",
          requestId:      request.id,
        }).catch(e => console.error("Intro request email failed:", e));
      }
      res.json(request);
    } catch (e: any) { res.status(400).json({ error: e.message }); }
  });

  // Get intro requests waiting on a member's action
  app.get("/api/profiles/:id/intro-requests/incoming", (req, res) => {
    res.json(storage.getIntroRequestsForProfile(parseInt(req.params.id)));
  });

  // Get intro requests made by a member
  app.get("/api/profiles/:id/intro-requests/outgoing", (req, res) => {
    res.json(storage.getIntroRequestsByRequester(parseInt(req.params.id)));
  });

  // Approve / decline / complete an intro request
  app.patch("/api/intro-requests/:id", (req, res) => {
    try {
      const requestId = parseInt(req.params.id);
      const { status } = z.object({
        status: z.enum(["approved", "declined", "completed"]),
      }).parse(req.body);
      const result = storage.resolveIntroRequest(requestId, status);
      if (!result) return res.status(404).json({ error: "Request not found" });

      const connector = storage.getProfile(result.viaProfileId);
      const searcher  = storage.getProfile(result.fromProfileId);

      if (status === "approved" && searcher && connector) {
        // Tell searcher their request was accepted
        sendIntroAcceptedEmail({
          searcherEmail:  searcher.email,
          searcherName:   searcher.name,
          connectorName:  connector.name,
          targetName:     result.targetName,
        }).catch(e => console.error("Intro accepted email failed:", e));
      }

      if (status === "completed" && searcher && connector) {
        // Tell searcher to confirm the intro
        sendIntroMadeEmail({
          searcherEmail:  searcher.email,
          searcherName:   searcher.name,
          connectorName:  connector.name,
          targetName:     result.targetName,
          requestId:      result.id,
        }).catch(e => console.error("Intro made email failed:", e));
        // Tell connector their points were awarded
        const updatedConnector = storage.getProfile(result.viaProfileId);
        if (updatedConnector) {
          sendPointsAwardedEmail({
            connectorEmail: connector.email,
            connectorName:  connector.name,
            pointsEarned:   POINT_VALUES.intro_made,
            action:         `Introduction to ${result.targetName}`,
            totalPoints:    updatedConnector.points ?? 0,
            tierTitle:      getReputationTier(updatedConnector.points ?? 0).title,
          }).catch(e => console.error("Points email failed:", e));
        }
      }

      res.json({ success: true, result });
    } catch (e: any) { res.status(400).json({ error: e.message }); }
  });
}
