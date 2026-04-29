import { useState, useEffect } from "react";
import { Link, useSearch } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Search, User, ArrowRight, Loader2, ChevronRight, Sparkles } from "lucide-react";

interface PathResult {
  path: string[] | null;
  degrees: number | null;
}

const FAMOUS_PEOPLE = [
  "Donald Trump",
  "Elon Musk",
  "Barack Obama",
  "Taylor Swift",
  "Warren Buffett",
  "Jeff Bezos",
  "Tim Cook",
  "Bill Gates",
];

function DegreesBadge({ degrees }: { degrees: number }) {
  const color =
    degrees <= 2 ? "text-green-400 border-green-400/40 bg-green-400/10" :
    degrees <= 4 ? "text-primary border-primary/40 bg-primary/10" :
    "text-accent border-accent/40 bg-accent/10";
  return (
    <div className={`inline-flex items-center gap-2 border rounded-full px-5 py-2 text-lg font-bold ${color}`}>
      {degrees}° of separation
    </div>
  );
}

function ConnectionChain({ path }: { path: string[] }) {
  const avatarColors = [
    "hsl(174 80% 45%)",
    "hsl(268 80% 68%)",
    "hsl(174 60% 55%)",
    "hsl(200 80% 55%)",
    "hsl(320 70% 60%)",
    "hsl(174 80% 45%)",
    "hsl(268 80% 68%)",
  ];

  return (
    <div className="space-y-3">
      {path.map((name, i) => (
        <div key={i} className="flex items-start gap-3">
          {/* Node */}
          <div className="flex-shrink-0 flex flex-col items-center">
            <div
              className="connection-node w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-background"
              style={{ background: avatarColors[i % avatarColors.length] }}
            >
              {name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase()}
            </div>
            {i < path.length - 1 && (
              <div className="connection-line w-px flex-1 min-h-[20px] mt-1" style={{ background: `${avatarColors[i % avatarColors.length]}40` }} />
            )}
          </div>

          {/* Info */}
          <div className="connection-node pt-1.5 flex-1 pb-3">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground">{name}</span>
              {i === 0 && (
                <span className="text-xs bg-primary/20 text-primary border border-primary/30 rounded-full px-2 py-0.5">You</span>
              )}
              {i === path.length - 1 && (
                <span className="text-xs bg-accent/20 text-accent border border-accent/30 rounded-full px-2 py-0.5">Target</span>
              )}
            </div>
            {i < path.length - 1 && (
              <p className="text-xs text-muted-foreground mt-0.5">
                knows <span className="text-foreground/70 font-medium">{path[i + 1]}</span>
              </p>
            )}
          </div>

          {/* Step number */}
          {i > 0 && (
            <div className="text-xs text-muted-foreground pt-2 flex-shrink-0">
              Step {i}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export default function FindPath() {
  const search = useSearch();
  const isDemo = search.includes("demo=true");
  const { toast } = useToast();

  const [yourEmail, setYourEmail] = useState(isDemo ? "demo@sixdegrees.app" : "");
  const [targetName, setTargetName] = useState(isDemo ? "Donald Trump" : "");
  const [result, setResult] = useState<PathResult | null>(null);
  const [seeded, setSeeded] = useState(false);

  // Seed demo data
  const seedMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/seed").then(r => r.json()),
    onSuccess: () => setSeeded(true),
  });

  useEffect(() => {
    if (isDemo && !seeded) {
      seedMutation.mutate();
    }
  }, [isDemo]);

  const findPath = useMutation({
    mutationFn: (data: { startEmail: string; targetName: string }) =>
      apiRequest("POST", "/api/find-path", data).then(r => r.json()),
    onSuccess: (data: PathResult) => {
      setResult(data);
      if (!data.path) {
        toast({
          title: "No path found",
          description: "No connection exists yet — invite more people to join your network!",
        });
      }
    },
    onError: () => toast({ title: "Error", description: "Something went wrong", variant: "destructive" }),
  });

  const handleSearch = () => {
    if (!yourEmail.trim() || !targetName.trim()) return;
    setResult(null);
    findPath.mutate({ startEmail: yourEmail, targetName });
  };

  return (
    <div className="min-h-screen mesh-bg">
      <nav className="flex items-center justify-between px-6 py-4 border-b border-border/40 max-w-4xl mx-auto">
        <Link href="/" className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors text-sm">
          <ArrowLeft size={16} /> Back
        </Link>
        <span className="font-semibold" style={{ fontFamily: "var(--font-display)" }}>Find Your Connection</span>
        <Link href="/join" className="text-xs text-primary hover:text-primary/80 transition-colors">Join Network →</Link>
      </nav>

      <div className="max-w-2xl mx-auto px-6 py-12">
        {isDemo && (
          <div className="animate-slide-in bg-primary/10 border border-primary/30 rounded-xl p-4 mb-8 flex items-center gap-3">
            <Sparkles size={18} className="text-primary flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-primary">Demo Mode</p>
              <p className="text-xs text-muted-foreground">We've loaded a sample network showing a 4-step path to President Trump.</p>
            </div>
          </div>
        )}

        <h1 style={{ fontFamily: "var(--font-display)" }} className="text-3xl font-bold mb-2">Find Your Connection</h1>
        <p className="text-muted-foreground text-sm mb-8">
          Enter your email (to identify you in the network) and who you want to reach.
        </p>

        {/* Search form */}
        <div className="bg-card border border-border rounded-2xl p-6 mb-8 space-y-4">
          <div>
            <label className="text-sm font-medium block mb-1.5">Your Email</label>
            <Input
              type="email"
              placeholder="you@example.com"
              value={yourEmail}
              onChange={e => setYourEmail(e.target.value)}
              data-testid="input-your-email"
            />
            <p className="text-xs text-muted-foreground mt-1">Must match the email you registered with. <Link href="/join" className="text-primary">Join first →</Link></p>
          </div>

          <div>
            <label className="text-sm font-medium block mb-1.5">Who do you want to reach?</label>
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="e.g. Donald Trump, Elon Musk..."
                value={targetName}
                onChange={e => setTargetName(e.target.value)}
                className="pl-9"
                onKeyDown={e => e.key === "Enter" && handleSearch()}
                data-testid="input-target-name"
              />
            </div>
          </div>

          {/* Quick picks */}
          <div>
            <p className="text-xs text-muted-foreground mb-2">Try these:</p>
            <div className="flex flex-wrap gap-2">
              {FAMOUS_PEOPLE.map(name => (
                <button
                  key={name}
                  onClick={() => setTargetName(name)}
                  className={`text-xs px-3 py-1 rounded-full border transition-colors ${
                    targetName === name
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:text-foreground hover:border-foreground/30"
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>

          <Button
            onClick={handleSearch}
            disabled={!yourEmail.trim() || !targetName.trim() || findPath.isPending || seedMutation.isPending}
            className="w-full gap-2"
            data-testid="button-find-path"
          >
            {findPath.isPending || seedMutation.isPending ? (
              <><Loader2 size={16} className="animate-spin" /> Searching network...</>
            ) : (
              <><Search size={16} /> Find Connection</>
            )}
          </Button>
        </div>

        {/* Results */}
        {result && (
          <div className="animate-slide-in">
            {result.path ? (
              <div className="bg-card border border-border rounded-2xl overflow-hidden">
                {/* Header */}
                <div className="px-6 pt-6 pb-4 border-b border-border">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-lg font-bold" style={{ fontFamily: "var(--font-display)" }}>Connection Found</h2>
                    <DegreesBadge degrees={result.degrees!} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    You can reach <strong className="text-foreground">{result.path[result.path.length - 1]}</strong> through{" "}
                    <strong className="text-foreground">{result.degrees} introduction{result.degrees !== 1 ? "s" : ""}</strong>.
                  </p>
                </div>

                {/* Chain */}
                <div className="p-6">
                  <ConnectionChain path={result.path} />
                </div>

                {/* Action hint */}
                <div className="px-6 pb-6">
                  <div className="bg-secondary/50 rounded-xl p-4 text-sm text-muted-foreground">
                    <p className="font-medium text-foreground mb-1">Your next step:</p>
                    <p>Reach out to <strong className="text-foreground">{result.path[1]}</strong> and ask for an introduction to{" "}
                    <strong className="text-foreground">{result.path[2] || result.path[result.path.length - 1]}</strong>.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-card border border-border rounded-2xl p-10 text-center">
                <div className="w-14 h-14 rounded-full bg-secondary flex items-center justify-center mx-auto mb-4">
                  <User size={24} className="text-muted-foreground" />
                </div>
                <h3 className="font-bold text-lg mb-2">No path found yet</h3>
                <p className="text-muted-foreground text-sm mb-6 max-w-xs mx-auto">
                  The network doesn't have enough members to connect you to <strong>{targetName}</strong> yet.
                </p>
                <Link href="/join" className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-6 py-2.5 rounded-full font-medium text-sm hover:opacity-90 transition-opacity">
                  Invite contacts to join <ArrowRight size={14} />
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Explain the theory */}
        {!result && (
          <div className="bg-card border border-border rounded-2xl p-6">
            <h3 className="font-semibold mb-3">How the algorithm works</h3>
            <p className="text-sm text-muted-foreground leading-relaxed mb-4">
              SixLink uses a <strong className="text-foreground">Breadth-First Search (BFS)</strong> algorithm on the combined contact graph of all members. It finds the shortest chain connecting any two people.
            </p>
            <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
              {["You", "→ Contact A", "→ Their Contact B", "→ Their Contact C", "→ Target"].map((step, i) => (
                <span key={i} className={i === 0 ? "text-primary font-medium" : i === 4 ? "text-accent font-medium" : ""}>
                  {step}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
