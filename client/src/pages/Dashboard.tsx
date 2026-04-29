import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft, Star, Trophy, Users, CheckCircle,
  Clock, XCircle, Bell, TrendingUp, Award, ArrowRight,
  ArrowLeftRight, UserPlus, Handshake, Zap, Search
} from "lucide-react";
import { Button } from "@/components/ui/button";

const TIERS = [
  { min: 0,    max: 99,        title: "Member",              color: "text-white/50",   bg: "bg-white/10",        bar: "#6b7280" },
  { min: 100,  max: 299,       title: "Connector",           color: "text-blue-400",   bg: "bg-blue-400/15",     bar: "#60a5fa" },
  { min: 300,  max: 599,       title: "Bridge Builder",      color: "text-teal-400",   bg: "bg-teal-400/15",     bar: "#2dd4bf" },
  { min: 600,  max: 999,       title: "Network Leader",      color: "text-purple-400", bg: "bg-purple-400/15",   bar: "#c084fc" },
  { min: 1000, max: Infinity,  title: "Founding Ambassador", color: "text-amber-400",  bg: "bg-amber-400/15",    bar: "#fbbf24" },
];
function getTier(pts: number)     { return TIERS.find(t => pts >= t.min && pts <= t.max) ?? TIERS[0]; }
function getTierNext(pts: number) { return TIERS.find(t => pts < t.min) ?? null; }

const STATUS_CFG: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  pending:   { label: "Pending",   color: "text-amber-400",  icon: <Clock size={12} /> },
  approved:  { label: "Accepted",  color: "text-blue-400",   icon: <CheckCircle size={12} /> },
  declined:  { label: "Declined",  color: "text-red-400",    icon: <XCircle size={12} /> },
  completed: { label: "Completed", color: "text-green-400",  icon: <CheckCircle size={12} /> },
};

const ACTION_CFG: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  join:             { label: "Joined SixLink",            icon: <UserPlus size={13} />,       color: "text-primary" },
  upload_400:       { label: "Uploaded 400+ contacts",    icon: <Users size={13} />,           color: "text-primary" },
  intro_accepted:   { label: "Accepted intro request",    icon: <CheckCircle size={13} />,     color: "text-blue-400" },
  intro_made:       { label: "Made an introduction",      icon: <Handshake size={13} />,       color: "text-green-400" },
  intro_completed:  { label: "Introduction confirmed",    icon: <CheckCircle size={13} />,     color: "text-green-400" },
  invite_joined:    { label: "Invited someone who joined",icon: <UserPlus size={13} />,        color: "text-purple-400" },
  review_received:  { label: "Received a review",         icon: <Star size={13} />,            color: "text-amber-400" },
  path_used:        { label: "Path used successfully",    icon: <ArrowRight size={13} />,      color: "text-teal-400" },
};

function Badge({ label, color, bg }: { label: string; color: string; bg: string }) {
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${color} ${bg}`}>
      <Trophy size={11} /> {label}
    </span>
  );
}

type Tab = "activity" | "connections" | "incoming" | "outgoing" | "leaderboard";

export default function Dashboard() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [emailInput, setEmailInput] = useState("");
  const [emailError, setEmailError] = useState("");
  const [profileId, setProfileId] = useState<number | null>(null);
  const [profileData, setProfileData] = useState<any>(null);
  const [tab, setTab] = useState<Tab>("activity");

  const handleEmailLogin = async () => {
    const email = emailInput.trim().toLowerCase();
    if (!email) { setEmailError("Please enter your email address"); return; }
    try {
      const res = await apiRequest("GET", `/api/profiles/by-email?email=${encodeURIComponent(email)}`);
      if (!res.ok) { setEmailError("No account found with that email. Did you join yet?"); return; }
      const profile = await res.json();
      setProfileData(profile);
      setProfileId(profile.id);
    } catch {
      setEmailError("Something went wrong. Please try again.");
    }
  };

  const { data: leaderboard = [] } = useQuery({
    queryKey: ["/api/leaderboard"],
    queryFn: () => apiRequest("GET", "/api/leaderboard").then(r => r.json()),
  });

  const { data: pointsData } = useQuery({
    queryKey: ["/api/profiles", profileId, "points"],
    queryFn: () => apiRequest("GET", `/api/profiles/${profileId}/points`).then(r => r.json()),
    enabled: !!profileId,
  });

  const { data: contacts = [] } = useQuery({
    queryKey: ["/api/profiles", profileId, "contacts"],
    queryFn: () => apiRequest("GET", `/api/profiles/${profileId}/contacts`).then(r => r.json()),
    enabled: !!profileId,
  });

  const { data: incoming = [] } = useQuery({
    queryKey: ["/api/profiles", profileId, "intro-requests/incoming"],
    queryFn: () => apiRequest("GET", `/api/profiles/${profileId}/intro-requests/incoming`).then(r => r.json()),
    enabled: !!profileId,
    refetchInterval: 15000,
  });

  const { data: outgoing = [] } = useQuery({
    queryKey: ["/api/profiles", profileId, "intro-requests/outgoing"],
    queryFn: () => apiRequest("GET", `/api/profiles/${profileId}/intro-requests/outgoing`).then(r => r.json()),
    enabled: !!profileId,
    refetchInterval: 15000,
  });

  const resolveIntro = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      apiRequest("PATCH", `/api/intro-requests/${id}`, { status }).then(r => r.json()),
    onSuccess: (_, vars) => {
      const msgs: Record<string, string> = {
        approved:  "Accepted — +10 SixLink Points awarded!",
        declined:  "Request declined.",
        completed: "Introduction confirmed — +25 Points awarded!",
      };
      toast({ title: msgs[vars.status] ?? "Updated" });
      qc.invalidateQueries({ queryKey: ["/api/profiles", profileId] });
      qc.invalidateQueries({ queryKey: ["/api/leaderboard"] });
    },
  });

  const pts          = pointsData?.points ?? 0;
  const tier         = getTier(pts);
  const nextTier     = getTierNext(pts);
  const pctToNext    = nextTier ? Math.min(99, Math.round((pts / nextTier.min) * 100)) : 100;
  const pendingCount = incoming.filter((r: any) => r.status === "pending").length;
  const history      = (pointsData?.history ?? []).slice().reverse();

  // Build unified activity feed
  const activityFeed = [
    ...history.map((h: any) => ({ type: "points", date: h.createdAt, data: h })),
    ...incoming.map((r: any) => ({ type: "incoming", date: r.createdAt, data: r })),
    ...outgoing.map((r: any) => ({ type: "outgoing", date: r.createdAt, data: r })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const TABS: { id: Tab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "activity",    label: "All Activity",       icon: <TrendingUp size={13} /> },
    { id: "connections", label: "My Contacts",        icon: <Users size={13} />, badge: contacts.length },
    { id: "incoming",    label: "Intro Requests In",  icon: <Bell size={13} />,  badge: pendingCount || undefined },
    { id: "outgoing",    label: "My Requests Out",    icon: <Search size={13} /> },
    { id: "leaderboard", label: "Leaderboard",        icon: <Star size={13} /> },
  ];

  return (
    <div className="min-h-screen mesh-bg">
      <nav className="flex items-center justify-between px-6 py-4 border-b border-border/40 max-w-5xl mx-auto">
        <Link href="/" className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors text-sm">
          <ArrowLeft size={16} /> Home
        </Link>
        <span className="font-semibold" style={{ fontFamily: "var(--font-display)" }}>My Dashboard</span>
        <div />
      </nav>

      <div className="max-w-5xl mx-auto px-6 py-10">

        {/* ── Email login gate ── */}
        {!profileId ? (
          <div className="max-w-sm mx-auto text-center py-16">
            <Award size={40} className="text-primary mx-auto mb-4" />
            <h2 className="text-xl font-bold mb-2" style={{ fontFamily: "var(--font-display)" }}>Your Dashboard</h2>
            <p className="text-muted-foreground text-sm mb-6">
              Enter the email address you used when joining to see your points, connections, and introductions.
            </p>
            <input
              type="email"
              placeholder="your@email.com"
              className="w-full bg-card border border-border rounded-xl px-4 py-3 text-center text-base mb-1 focus:outline-none focus:border-primary transition-colors"
              value={emailInput}
              onChange={e => { setEmailInput(e.target.value); setEmailError(""); }}
              onKeyDown={e => e.key === "Enter" && handleEmailLogin()}
              data-testid="input-dashboard-email"
            />
            {emailError && <p className="text-red-400 text-xs mb-3">{emailError}</p>}
            <Button className="w-full mt-3" onClick={handleEmailLogin} data-testid="button-dashboard-login">
              View My Dashboard
            </Button>
            <p className="text-muted-foreground text-xs mt-4">
              Not a member yet?{" "}
              <Link href="/join" className="text-primary hover:underline">Join free →</Link>
            </p>
            <button onClick={() => setTab("leaderboard")} className="text-primary text-sm hover:underline mt-4 block mx-auto">
              View public leaderboard →
            </button>
          </div>
        ) : (
          <>
            {/* ── Points hero card ── */}
            <div className="rounded-3xl p-6 mb-6 border border-border relative overflow-hidden"
              style={{ background: "linear-gradient(135deg, hsl(218 47% 10%), hsl(218 47% 14%))" }}>
              <div className="absolute inset-0 opacity-15 pointer-events-none"
                style={{ background: "radial-gradient(at 30% 0%, hsl(174 80% 45%) 0%, transparent 60%)" }} />
              <div className="relative z-10">
                {profileData && (
                  <div className="flex items-center gap-3 mb-5">
                    <div className="w-10 h-10 rounded-full bg-primary/30 flex items-center justify-center text-primary font-bold text-base shrink-0">
                      {profileData.name?.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-bold text-white">{profileData.name}</p>
                      <p className="text-white/40 text-xs">{profileData.organization ?? profileData.email}</p>
                    </div>
                    <div className="ml-auto">
                      <Badge label={profileData.privacyTier === "public" ? "Public" : profileData.privacyTier === "semi" ? "Semi-Public" : "Private"}
                        color="text-white/50" bg="bg-white/10" />
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-start gap-6 mb-5">
                  {/* Points */}
                  <div className="flex-1 min-w-[140px]">
                    <p className="text-white/40 text-xs uppercase tracking-widest mb-1">SixLink Points</p>
                    <div className="text-5xl font-black text-primary" style={{ fontFamily: "var(--font-display)" }}>
                      {pts.toLocaleString()}
                    </div>
                    <div className="mt-2"><Badge label={tier.title} color={tier.color} bg={tier.bg} /></div>
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-3 gap-3 flex-1 min-w-[240px]">
                    {[
                      { label: "Contacts",       val: contacts.length,                            icon: <Users size={14} /> },
                      { label: "Intros Given",   val: incoming.filter((r:any) => r.status === "completed").length, icon: <Handshake size={14} /> },
                      { label: "Intros Received",val: outgoing.filter((r:any) => r.status === "completed").length, icon: <ArrowLeftRight size={14} /> },
                    ].map((s, i) => (
                      <div key={i} className="bg-white/5 rounded-2xl p-3 text-center border border-white/10">
                        <div className="text-primary mb-1">{s.icon}</div>
                        <div className="text-xl font-bold text-white">{s.val}</div>
                        <div className="text-white/40 text-xs mt-0.5">{s.label}</div>
                      </div>
                    ))}
                  </div>

                  {/* Pending alert */}
                  {pendingCount > 0 && (
                    <div className="flex items-center gap-2 bg-amber-400/20 border border-amber-400/30 text-amber-400 px-4 py-3 rounded-2xl cursor-pointer"
                      onClick={() => setTab("incoming")}>
                      <Bell size={16} />
                      <div>
                        <div className="font-bold text-lg leading-none">{pendingCount}</div>
                        <div className="text-xs">pending</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Progress bar to next tier */}
                {nextTier && (
                  <div>
                    <div className="flex justify-between text-xs text-white/40 mb-1.5">
                      <span>Progress to <strong className="text-white/60">{nextTier.title}</strong></span>
                      <span>{pts} / {nextTier.min} pts &nbsp;·&nbsp; {nextTier.min - pts} more needed</span>
                    </div>
                    <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-700"
                        style={{ width: `${pctToNext}%`, background: `linear-gradient(90deg, hsl(174 80% 45%), ${nextTier ? getTier(nextTier.min).bar : "#fbbf24"})` }} />
                    </div>
                  </div>
                )}
                {!nextTier && (
                  <div className="text-amber-400 text-sm font-semibold">
                    ★ Founding Ambassador — maximum network priority achieved
                  </div>
                )}
              </div>
            </div>

            {/* ── Earn points quick guide ── */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
              {[
                { a: "Accept intro request",       p: "+10" },
                { a: "Make an introduction",        p: "+25" },
                { a: "Intro leads to meeting",      p: "+50" },
                { a: "Invite someone who joins",    p: "+30" },
              ].map((item, i) => (
                <div key={i} className="bg-card border border-border rounded-xl p-3 text-center">
                  <div className="text-primary font-bold text-lg">{item.p}</div>
                  <div className="text-xs text-muted-foreground mt-0.5 leading-snug">{item.a}</div>
                </div>
              ))}
            </div>

            {/* ── Tabs ── */}
            <div className="flex gap-0 mb-6 border-b border-border overflow-x-auto">
              {TABS.map(t => (
                <button key={t.id} onClick={() => setTab(t.id)}
                  className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px whitespace-nowrap ${
                    tab === t.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}>
                  {t.icon} {t.label}
                  {!!t.badge && (
                    <span className="ml-1 bg-primary text-primary-foreground text-xs font-bold px-1.5 py-0.5 rounded-full leading-none">
                      {t.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* ── ALL ACTIVITY ── */}
            {tab === "activity" && (
              <div className="space-y-2">
                {activityFeed.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground text-sm">No activity yet. Make introductions to start earning points.</div>
                ) : activityFeed.map((item, i) => {
                  if (item.type === "points") {
                    const h = item.data;
                    const cfg = ACTION_CFG[h.action] ?? { label: h.action.replace(/_/g," "), icon: <Zap size={13}/>, color: "text-primary" };
                    return (
                      <div key={i} className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3">
                        <div className={`${cfg.color} shrink-0`}>{cfg.icon}</div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium">{cfg.label}</p>
                          {h.note && <p className="text-xs text-muted-foreground truncate">{h.note}</p>}
                          <p className="text-xs text-muted-foreground/50">{new Date(h.createdAt).toLocaleString()}</p>
                        </div>
                        <div className="text-primary font-bold text-base shrink-0">+{h.points} pts</div>
                      </div>
                    );
                  }
                  if (item.type === "incoming" || item.type === "outgoing") {
                    const r = item.data;
                    const s = STATUS_CFG[r.status] ?? STATUS_CFG.pending;
                    const isIn = item.type === "incoming";
                    return (
                      <div key={i} className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3">
                        <div className={`shrink-0 ${isIn ? "text-blue-400" : "text-teal-400"}`}>
                          {isIn ? <Handshake size={13}/> : <Search size={13}/>}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium">
                            {isIn ? "Intro request received" : "Intro request sent"} — <span className="text-primary">{r.targetName}</span>
                          </p>
                          {r.message && <p className="text-xs text-muted-foreground italic truncate">"{r.message}"</p>}
                          <p className="text-xs text-muted-foreground/50">{new Date(r.createdAt).toLocaleString()}</p>
                        </div>
                        <div className={`flex items-center gap-1 text-xs font-medium shrink-0 ${s.color}`}>
                          {s.icon} {s.label}
                        </div>
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            )}

            {/* ── MY CONTACTS ── */}
            {tab === "connections" && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <p className="text-sm text-muted-foreground">{contacts.length} contacts in your network</p>
                  <Link href="/join" className="text-xs text-primary hover:underline">+ Add more contacts</Link>
                </div>
                {contacts.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground text-sm">
                    No contacts yet. <Link href="/join" className="text-primary hover:underline">Upload your contacts →</Link>
                  </div>
                ) : (
                  <div className="bg-card border border-border rounded-2xl overflow-hidden">
                    <div className="max-h-[480px] overflow-y-auto divide-y divide-border">
                      {contacts.map((c: any, i: number) => (
                        <div key={i} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/20 transition-colors">
                          <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary text-xs font-bold shrink-0">
                            {c.contactName.charAt(0).toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{c.contactName}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {[c.contactTitle, c.contactOrg].filter(Boolean).join(" · ") || c.contactEmail || "—"}
                            </p>
                          </div>
                          <div className="flex shrink-0 gap-0.5">
                            {Array.from({ length: 5 }).map((_, si) => (
                              <div key={si} className={`w-1.5 h-1.5 rounded-full ${si < (c.strength ?? 3) ? "bg-primary" : "bg-white/10"}`} />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── INCOMING INTRO REQUESTS ── */}
            {tab === "incoming" && (
              <div className="space-y-4">
                {incoming.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground text-sm">
                    No introduction requests yet. As your points grow, members will seek your help — and reward you for it.
                  </div>
                ) : incoming.map((req: any) => (
                  <div key={req.id} className="bg-card border border-border rounded-2xl p-5">
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div>
                        <p className="font-semibold text-sm">Request to introduce someone to <span className="text-primary">{req.targetName}</span></p>
                        {req.message && <p className="text-sm text-muted-foreground italic mt-1">"{req.message}"</p>}
                        <p className="text-xs text-muted-foreground/60 mt-1">{new Date(req.createdAt).toLocaleString()}</p>
                      </div>
                      <div className={`flex items-center gap-1 text-xs font-medium shrink-0 ${STATUS_CFG[req.status]?.color}`}>
                        {STATUS_CFG[req.status]?.icon} {STATUS_CFG[req.status]?.label}
                      </div>
                    </div>
                    <div className="bg-primary/10 border border-primary/20 rounded-xl px-3 py-2 mb-3 text-xs text-primary">
                      Accept → <strong>+10 pts</strong> &nbsp;·&nbsp; Make the intro → <strong>+25 pts</strong> &nbsp;·&nbsp; Meeting confirmed → <strong>+50 pts</strong>
                    </div>
                    {req.status === "pending" && (
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" className="flex-1 text-red-400 border-red-400/30 hover:bg-red-400/10"
                          onClick={() => resolveIntro.mutate({ id: req.id, status: "declined" })}>
                          Decline
                        </Button>
                        <Button size="sm" className="flex-1"
                          onClick={() => resolveIntro.mutate({ id: req.id, status: "approved" })}>
                          Accept +10 pts
                        </Button>
                      </div>
                    )}
                    {req.status === "approved" && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-2">Reach out to your contact personally, then mark it done.</p>
                        <Button size="sm" className="w-full bg-green-600 hover:bg-green-700"
                          onClick={() => resolveIntro.mutate({ id: req.id, status: "completed" })}>
                          <CheckCircle size={14} className="mr-1.5" /> I Made This Introduction — +25 pts
                        </Button>
                      </div>
                    )}
                    {req.status === "completed" && (
                      <p className="text-xs text-green-400 text-center">Introduction made — points awarded. Thank you.</p>
                    )}
                    {req.status === "declined" && (
                      <p className="text-xs text-muted-foreground text-center">You declined this request.</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* ── OUTGOING REQUESTS ── */}
            {tab === "outgoing" && (
              <div className="space-y-4">
                {outgoing.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground text-sm">
                    No introduction requests sent yet.{" "}
                    <Link href="/find" className="text-primary hover:underline">Find a connection →</Link>
                  </div>
                ) : outgoing.map((req: any) => (
                  <div key={req.id} className="bg-card border border-border rounded-2xl p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm">You requested to meet <span className="text-primary">{req.targetName}</span></p>
                        {req.message && <p className="text-sm text-muted-foreground italic mt-1">"{req.message}"</p>}
                        <p className="text-xs text-muted-foreground/60 mt-1">{new Date(req.createdAt).toLocaleString()}</p>
                      </div>
                      <div className={`flex items-center gap-1 text-xs font-medium shrink-0 ${STATUS_CFG[req.status]?.color}`}>
                        {STATUS_CFG[req.status]?.icon} {STATUS_CFG[req.status]?.label}
                      </div>
                    </div>
                    {req.status === "pending" && (
                      <div className="mt-3 bg-amber-400/10 border border-amber-400/20 rounded-xl px-3 py-2 text-xs text-amber-400">
                        Waiting for your connector to respond. They've been notified by email.
                      </div>
                    )}
                    {req.status === "approved" && (
                      <div className="mt-3 bg-blue-500/10 border border-blue-500/20 rounded-xl px-3 py-2 text-xs text-blue-400">
                        Accepted — your connector is reaching out to their contact now.
                      </div>
                    )}
                    {req.status === "completed" && (
                      <div className="mt-3 bg-green-500/10 border border-green-500/20 rounded-xl px-3 py-2 text-xs text-green-400">
                        Introduction made. Reach out and make the most of it.
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ── LEADERBOARD — always visible ── */}
        {tab === "leaderboard" && (
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Star size={16} className="text-amber-400" />
              <h2 className="text-base font-bold">Community Leaderboard</h2>
              <span className="text-xs text-muted-foreground ml-1">— ranked by introductions made</span>
            </div>
            {leaderboard.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground text-sm">
                No members yet. <Link href="/join" className="text-primary hover:underline">Be the first →</Link>
              </div>
            ) : (
              <div className="space-y-2">
                {leaderboard.map((m: any, i: number) => {
                  const t = getTier(m.points);
                  const isMe = profileId && m.id === profileId;
                  return (
                    <div key={m.id}
                      className={`flex items-center gap-3 rounded-xl px-4 py-3 border transition-colors ${
                        isMe ? "border-primary bg-primary/10" : i < 3 ? "border-primary/20 bg-card" : "border-border bg-card"
                      }`}>
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        i === 0 ? "bg-amber-400 text-black" :
                        i === 1 ? "bg-white/20 text-white" :
                        i === 2 ? "bg-amber-700/50 text-amber-300" : "bg-white/5 text-white/30"
                      }`}>{i + 1}</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{m.name} {isMe && <span className="text-primary text-xs">(you)</span>}</p>
                        {m.organization && <p className="text-xs text-muted-foreground truncate">{m.organization}</p>}
                      </div>
                      <Badge label={t.title} color={t.color} bg={t.bg} />
                      <div className="text-primary font-bold text-sm shrink-0 w-16 text-right">{m.points.toLocaleString()} pts</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
