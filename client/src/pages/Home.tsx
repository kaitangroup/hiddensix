import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Users, Network, Search, ArrowRight, Zap, Shield, Lock, Eye, TrendingUp, Target, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";

function SixLinkLogo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-label="SixLink logo">
      <circle cx="20" cy="8" r="4" fill="hsl(174 80% 45%)" />
      <circle cx="34" cy="18" r="3" fill="hsl(268 80% 68%)" />
      <circle cx="32" cy="33" r="3" fill="hsl(174 80% 45%)" />
      <circle cx="8" cy="18" r="3" fill="hsl(268 80% 68%)" />
      <circle cx="10" cy="33" r="3" fill="hsl(174 80% 45%)" />
      <circle cx="20" cy="30" r="5" fill="hsl(174 80% 45%)" opacity="0.3" />
      <circle cx="20" cy="30" r="3" fill="hsl(174 80% 45%)" />
      <line x1="20" y1="12" x2="31" y2="17" stroke="hsl(174 80% 45%)" strokeWidth="1.5" opacity="0.6" />
      <line x1="20" y1="12" x2="9" y2="17" stroke="hsl(174 80% 45%)" strokeWidth="1.5" opacity="0.6" />
      <line x1="34" y1="21" x2="32" y2="30" stroke="hsl(268 80% 68%)" strokeWidth="1.5" opacity="0.5" />
      <line x1="8" y1="21" x2="10" y2="30" stroke="hsl(268 80% 68%)" strokeWidth="1.5" opacity="0.5" />
      <line x1="13" y1="33" x2="17" y2="30" stroke="hsl(174 80% 45%)" strokeWidth="1.5" opacity="0.6" />
      <line x1="29" y1="33" x2="23" y2="30" stroke="hsl(174 80% 45%)" strokeWidth="1.5" opacity="0.6" />
    </svg>
  );
}

function NetworkNode({ x, y, size, color, delay }: { x: number; y: number; size: number; color: string; delay: number }) {
  return (
    <div
      className="absolute rounded-full"
      style={{
        left: `${x}%`, top: `${y}%`,
        width: size, height: size,
        background: color,
        opacity: 0.6,
        transform: 'translate(-50%, -50%)',
        animation: `pulse-ring ${2 + delay}s ease-in-out ${delay}s infinite`,
      }}
    />
  );
}

// Animated counter that counts up to a target number
function AnimatedCount({ target, suffix = "" }: { target: number; suffix?: string }) {
  const [display, setDisplay] = useState(0);
  const ref = useRef<number>(0);

  useEffect(() => {
    if (target === 0) return;
    const duration = 1200;
    const start = performance.now();
    const startVal = ref.current;

    function tick(now: number) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(startVal + (target - startVal) * eased);
      setDisplay(current);
      ref.current = current;
      if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }, [target]);

  return <span>{display.toLocaleString()}{suffix}</span>;
}

// Milestone progress bar
function MilestoneBar({ milestones, current }: { milestones: any[]; current: number }) {
  return (
    <div className="relative w-full mt-2">
      {/* Track */}
      <div className="h-3 w-full rounded-full bg-white/10 relative overflow-hidden">
        {milestones.map((m, i) => {
          const pct = Math.min(100, (current / m.members) * 100);
          const segStart = i === 0 ? 0 : (milestones[i - 1].members / milestones[milestones.length - 1].members) * 100;
          const segEnd = (m.members / milestones[milestones.length - 1].members) * 100;
          const filled = current >= m.members;
          const partial = !filled && current > (milestones[i - 1]?.members ?? 0);
          return null; // handled by gradient bar below
        })}
        {/* Single gradient fill */}
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{
            width: `${Math.min(100, (current / milestones[milestones.length - 1].members) * 100)}%`,
            background: "linear-gradient(90deg, hsl(174 80% 45%), hsl(268 80% 68%))",
            minWidth: current > 0 ? "2px" : "0px",
          }}
        />
      </div>
      {/* Milestone tick marks */}
      <div className="relative h-0 w-full">
        {milestones.slice(0, -1).map((m, i) => {
          const pct = (m.members / milestones[milestones.length - 1].members) * 100;
          const reached = current >= m.members;
          return (
            <div
              key={i}
              className="absolute top-0 flex flex-col items-center"
              style={{ left: `${pct}%`, transform: "translateX(-50%)" }}
            >
              <div className={`w-1 h-3 rounded-full mt-[-6px] ${reached ? "bg-primary" : "bg-white/20"}`} />
            </div>
          );
        })}
      </div>
      {/* Labels below */}
      <div className="flex justify-between mt-3 text-xs text-white/40">
        <span>0</span>
        {milestones.slice(0, 4).map((m, i) => (
          <span key={i} className={current >= m.members ? "text-primary font-semibold" : ""}>
            {m.members >= 1000 ? `${m.members / 1000}K` : m.members}
          </span>
        ))}
        <span className={current >= milestones[milestones.length - 1].members ? "text-primary font-semibold" : ""}>
          {(milestones[milestones.length - 1].members / 1000).toFixed(0)}K
        </span>
      </div>
    </div>
  );
}

export default function Home() {
  const { data: stats, refetch } = useQuery({
    queryKey: ["/api/stats"],
    queryFn: () => apiRequest("GET", "/api/stats").then(r => r.json()),
    refetchInterval: 30000, // refresh every 30s for live feel
  });

  const totalMembers = stats?.profiles ?? 0;
  const goalMembers = stats?.goalMembers ?? 10000;
  const nextMilestone = stats?.nextMilestone;
  const currentMilestone = stats?.currentMilestone;
  const progressToNext = stats?.progressToNext ?? 0;
  const milestones = stats?.milestones ?? [];

  const pctToGoal = goalMembers > 0 ? Math.min(100, Math.round((totalMembers / goalMembers) * 100)) : 0;

  return (
    <div className="min-h-screen mesh-bg">
      {/* Nav */}
      <nav className="flex items-center justify-between px-6 py-4 border-b border-border/40 max-w-6xl mx-auto">
        <div className="flex items-center gap-2">
          <SixLinkLogo size={28} />
          <div>
            <span className="font-semibold text-lg" style={{ fontFamily: "var(--font-display)" }}>SixLink</span>
            <span className="text-xs text-muted-foreground ml-2 hidden sm:inline">The Six Degrees Project</span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/find" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Find Connection</Link>
          <Link href="/join" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Join</Link>
          <Link href="/dashboard" className="text-sm text-muted-foreground hover:text-foreground transition-colors">My Dashboard</Link>
          <Link href="/join" className="text-sm bg-primary text-primary-foreground px-4 py-1.5 rounded-full font-medium hover:opacity-90 transition-opacity">
            Become a Founding Member
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <div className="relative max-w-6xl mx-auto px-6 pt-20 pb-10 text-center overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <NetworkNode x={10} y={20} size={8} color="hsl(174 80% 45%)" delay={0} />
          <NetworkNode x={85} y={15} size={6} color="hsl(268 80% 68%)" delay={0.5} />
          <NetworkNode x={15} y={75} size={10} color="hsl(174 80% 45%)" delay={1} />
          <NetworkNode x={90} y={70} size={7} color="hsl(268 80% 68%)" delay={1.5} />
          <NetworkNode x={50} y={85} size={5} color="hsl(174 80% 45%)" delay={0.8} />
          <NetworkNode x={70} y={10} size={9} color="hsl(174 80% 45%)" delay={1.2} />
        </div>

        <div className="relative z-10 animate-fade-in">
          <div className="flex flex-wrap items-center justify-center gap-3 mb-8">
            <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/30 text-primary text-sm px-4 py-1.5 rounded-full">
              <Zap size={14} />
              Reveals your hidden connection to…
            </div>
            <div className="inline-flex items-center gap-2 bg-amber-400/10 border border-amber-400/30 text-amber-400 text-sm px-4 py-1.5 rounded-full">
              <Star size={14} />
              Earn points while connecting others
            </div>
          </div>

          <h1 style={{ fontFamily: "var(--font-display)" }} className="text-5xl md:text-7xl font-black text-foreground leading-tight mb-6">
            Get a Personal Intro<br />
            to <span className="text-transparent bg-clip-text" style={{ backgroundImage: "linear-gradient(135deg, hsl(174 80% 45%), hsl(268 80% 68%))"}}>Anyone on Earth.</span>
          </h1>

          <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
            Six degrees of separation is no longer a theory — it's a map. SixLink finds the real people connecting you to any professional, celebrity, or public figure, then shows you exactly who to ask for an introduction. <strong className="text-foreground">Your hidden path to anyone, finally made visible.</strong>
          </p>

          <div className="flex items-center justify-center gap-4 flex-wrap">
            <Link href="/join" className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-8 py-3.5 rounded-full font-semibold text-base hover:opacity-90 transition-opacity glow-teal">
              <Users size={18} />
              Become a Founding Member
            </Link>
            <Link href="/find" className="inline-flex items-center gap-2 bg-secondary text-foreground px-8 py-3.5 rounded-full font-semibold text-base hover:bg-secondary/80 transition-colors border border-border">
              <Search size={18} />
              Find a Connection
            </Link>
          </div>
        </div>
      </div>

      {/* ── MISSION CONTROL TRACKER ────────────────────────────── */}
      <div className="max-w-4xl mx-auto px-6 py-10">
        <div
          className="rounded-3xl p-8 border border-primary/30 relative overflow-hidden"
          style={{ background: "linear-gradient(135deg, hsl(218 47% 10%), hsl(218 47% 14%))" }}
        >
          {/* Glow */}
          <div className="absolute inset-0 opacity-20 pointer-events-none" style={{ background: "radial-gradient(at 50% 0%, hsl(174 80% 45%) 0%, transparent 70%)" }} />

          <div className="relative z-10">
            {/* Header */}
            <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                  <span className="text-xs font-semibold text-green-400 uppercase tracking-widest">Live</span>
                </div>
                <h2 style={{ fontFamily: "var(--font-display)" }} className="text-2xl font-bold text-white">
                  Mission Control
                </h2>
                <p className="text-white/50 text-sm mt-0.5">Building the network that connects every American — in real time</p>
              </div>
              <button
                onClick={() => refetch()}
                className="text-xs text-white/40 hover:text-white/70 transition-colors border border-white/10 px-3 py-1.5 rounded-full"
              >
                ↻ Refresh
              </button>
            </div>

            {/* Big numbers row */}
            <div className="grid grid-cols-3 gap-4 mb-8">
              <div className="bg-white/5 rounded-2xl p-4 text-center border border-white/10">
                <div className="text-3xl md:text-4xl font-black text-primary" style={{ fontFamily: "var(--font-display)" }}>
                  <AnimatedCount target={totalMembers} />
                </div>
                <div className="text-white/50 text-xs mt-1 uppercase tracking-wide">Members</div>
              </div>
              <div className="bg-white/5 rounded-2xl p-4 text-center border border-white/10">
                <div className="text-3xl md:text-4xl font-black text-accent" style={{ fontFamily: "var(--font-display)" }}>
                  <AnimatedCount target={stats?.connections ?? 0} />
                </div>
                <div className="text-white/50 text-xs mt-1 uppercase tracking-wide">Connections</div>
              </div>
              <div className="bg-white/5 rounded-2xl p-4 text-center border border-white/10">
                <div className="text-3xl md:text-4xl font-black text-white" style={{ fontFamily: "var(--font-display)" }}>
                  {pctToGoal}<span className="text-2xl">%</span>
                </div>
                <div className="text-white/50 text-xs mt-1 uppercase tracking-wide">To Goal</div>
              </div>
            </div>

            {/* Progress to next milestone */}
            {nextMilestone && (
              <div className="mb-6">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Target size={14} className="text-primary" />
                    <span className="text-white/70 text-sm font-medium">
                      Next unlock: <span className="text-primary font-semibold">{nextMilestone.label}</span>
                    </span>
                  </div>
                  <span className="text-white/40 text-xs">
                    {(nextMilestone.members - totalMembers).toLocaleString()} more members needed
                  </span>
                </div>
                {/* Progress bar to next milestone */}
                <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-1000"
                    style={{
                      width: `${progressToNext}%`,
                      background: "linear-gradient(90deg, hsl(174 80% 45%), hsl(268 80% 68%))",
                      minWidth: totalMembers > 0 ? "4px" : "0px",
                    }}
                  />
                </div>
                <p className="text-white/35 text-xs mt-1.5 italic">{nextMilestone.detail}</p>
              </div>
            )}

            {/* Current milestone badge */}
            {currentMilestone && (
              <div className="mb-6 inline-flex items-center gap-2 bg-primary/20 border border-primary/40 text-primary text-sm px-4 py-2 rounded-full">
                <span>✓</span>
                <span className="font-semibold">{currentMilestone.label} — Unlocked</span>
              </div>
            )}

            {/* Full milestone roadmap */}
            {milestones.length > 0 && (
              <div className="mt-4">
                <p className="text-white/40 text-xs uppercase tracking-widest mb-3 flex items-center gap-2">
                  <TrendingUp size={11} /> Milestone Roadmap
                </p>
                <div className="space-y-2">
                  {milestones.map((m: any, i: number) => {
                    const reached = totalMembers >= m.members;
                    const isNext = !reached && (i === 0 || totalMembers >= milestones[i - 1].members);
                    return (
                      <div
                        key={i}
                        className={`flex items-center gap-3 text-sm rounded-xl px-3 py-2 transition-colors ${
                          reached
                            ? "bg-primary/15 border border-primary/30"
                            : isNext
                            ? "bg-white/5 border border-white/15"
                            : "border border-transparent opacity-40"
                        }`}
                      >
                        <span className={`text-base w-5 text-center ${reached ? "text-primary" : isNext ? "text-white/50" : "text-white/20"}`}>
                          {reached ? "✓" : isNext ? "◎" : "○"}
                        </span>
                        <span className={`font-mono text-xs w-14 text-right shrink-0 ${reached ? "text-primary" : "text-white/30"}`}>
                          {m.members >= 1000 ? `${m.members / 1000}K` : m.members}
                        </span>
                        <span className={`font-medium ${reached ? "text-white" : isNext ? "text-white/70" : "text-white/30"}`}>
                          {m.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CTA inside tracker */}
            <div className="mt-6 pt-6 border-t border-white/10 flex items-center justify-between flex-wrap gap-3">
              <p className="text-white/50 text-sm max-w-xs">
                Every member added makes the paths shorter and more useful for everyone — including you.
              </p>
              <Link
                href="/join"
                className="inline-flex items-center gap-2 bg-primary text-white text-sm font-semibold px-6 py-2.5 rounded-full hover:opacity-90 transition-opacity"
              >
                Add My Contacts <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Privacy Promise */}
      <div className="max-w-6xl mx-auto px-6 py-10">
        <div className="text-center mb-8">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest mb-3">You Control What Anyone Sees</h2>
          <p className="text-muted-foreground max-w-xl mx-auto text-sm leading-relaxed">
            Your contacts are converted to anonymous fingerprints on your device before anything is shared — we never see names or emails. You set exactly how much of your profile is visible to others, and you can change it any time.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-5">
          {[
            {
              icon: <Lock size={20} />,
              title: "🔒 Private (Default)",
              desc: "Your contacts are hashed on your device. Only that a connection exists is known — no names, no details, nothing identifiable. You're invisible in paths.",
              color: "text-primary",
            },
            {
              icon: <Shield size={20} />,
              title: "👤 Semi-Public",
              desc: "Choose what shows when you appear in someone's path — first name, industry, city. Each field is individually toggleable, just like Facebook's audience controls.",
              color: "text-accent",
            },
            {
              icon: <Eye size={20} />,
              title: "🌐 Open to Introductions",
              desc: "Opt in to be shown as a named link and receive introduction requests. Ideal for professionals actively seeking to expand their network.",
              color: "text-primary",
            },
          ].map((item, i) => (
            <div key={i} className="bg-card border border-border rounded-2xl p-6 hover:border-primary/30 transition-colors">
              <div className={`${item.color} mb-3`}>{item.icon}</div>
              <h3 className="text-base font-semibold mb-2">{item.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
        <p className="text-center text-xs text-muted-foreground mt-4">
          You can change your privacy tier at any time, exclude specific contacts, or delete your account entirely.
          &nbsp;<Link href="/terms" className="text-primary hover:underline">Terms of Use</Link>
        </p>
      </div>

      {/* How it works */}
      <div className="max-w-6xl mx-auto px-6 py-10">
        <h2 className="text-center text-sm font-semibold text-muted-foreground uppercase tracking-widest mb-10">How You Get the Introduction You Need</h2>
        <div className="grid md:grid-cols-3 gap-8">
          {[
            {
              step: "01",
              icon: <Users size={24} />,
              title: "Upload Your Contacts",
              desc: "Join and upload contacts from your iPhone (vCard), Google, or Outlook. You need at least 200 — that's what makes your slice of the network meaningful. Names never leave your device.",
              color: "text-primary",
            },
            {
              step: "02",
              icon: <Network size={24} />,
              title: "SixLink Maps the Chain",
              desc: "Our AI traces the real path between you and whoever you want to reach — through actual people, not guesses. Each link in the chain is a member who has agreed to make introductions.",
              color: "text-accent",
            },
            {
              step: "03",
              icon: <Search size={24} />,
              title: "Get the Introduction",
              desc: "You see the exact chain. You ask the first person in it. They introduce you to the next. Connectors earn points and recognition for every introduction they make — so they're motivated to help.",
              color: "text-primary",
            },
          ].map((item, i) => (
            <div key={i} className="bg-card border border-border rounded-2xl p-6 hover:border-primary/30 transition-colors">
              <div className={`${item.color} mb-4`}>{item.icon}</div>
              <div className="text-xs text-muted-foreground font-mono mb-2">{item.step}</div>
              <h3 className="text-lg font-semibold mb-3">{item.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Demo CTA */}
      <div className="max-w-6xl mx-auto px-6 pb-20">
        <div className="bg-card border border-border rounded-3xl p-10 text-center relative overflow-hidden glow-teal">
          <div className="absolute inset-0 opacity-10" style={{ background: "radial-gradient(at 50% 0%, hsl(174 80% 45%) 0%, transparent 60%)" }} />
          <div className="relative z-10">
            <h2 style={{ fontFamily: "var(--font-display)" }} className="text-3xl font-bold mb-4">See It Work Right Now</h2>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Run a live path-finding demo on a real network sample. No signup required — see the chain traced in seconds.
            </p>
            <Link href="/find?demo=true" className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-8 py-3 rounded-full font-semibold hover:opacity-90 transition-opacity">
              See a Path Found <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-border/40 py-8 text-center text-xs text-muted-foreground">
        <div className="flex items-center justify-center gap-2 mb-2">
          <SixLinkLogo size={16} />
          <span className="font-semibold">SixLink — The Six Degrees Project</span>
        </div>
        <p>Powered by AI. Built on real connections. Founded in New York.</p>
        <p className="mt-1">
          <Link href="/terms" className="hover:text-foreground transition-colors">Terms of Use</Link>
          {" · "}
          <span>© 2026 SixLink LLC, New York, NY · hiddensix.com</span>
        </p>
      </footer>
    </div>
  );
}
