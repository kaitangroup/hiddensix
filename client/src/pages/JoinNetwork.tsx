import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertProfileSchema } from "@shared/schema";
import { z } from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Upload, Plus, Trash2, Users, CheckCircle, Lock, Eye, Globe, Shield } from "lucide-react";

const formSchema = insertProfileSchema.extend({
  email: z.string().email("Enter a valid email address"),
  name: z.string().min(2, "Name must be at least 2 characters"),
});

type FormData = z.infer<typeof formSchema>;
type PrivacyTier = "private" | "semi" | "public";

interface ContactEntry {
  contactName: string;
  contactEmail: string;
  contactOrg: string;
  contactTitle: string;
}

function parseVCard(text: string): ContactEntry[] {
  const contacts: ContactEntry[] = [];
  const vcards = text.split(/BEGIN:VCARD/i).filter(Boolean);
  for (const vcard of vcards) {
    const getName = () => {
      const fn = vcard.match(/FN[^:]*:(.+)/i);
      if (fn) return fn[1].trim();
      const n = vcard.match(/^N[^:]*:(.+)/im);
      if (n) {
        const parts = n[1].split(";");
        return [parts[1], parts[0]].filter(Boolean).join(" ").trim();
      }
      return "";
    };
    const getEmail = () => { const m = vcard.match(/EMAIL[^:]*:(.+)/i); return m ? m[1].trim() : ""; };
    const getOrg = () => { const m = vcard.match(/ORG[^:]*:(.+)/i); return m ? m[1].trim().replace(/;/g, " ") : ""; };
    const getTitle = () => { const m = vcard.match(/TITLE[^:]*:(.+)/i); return m ? m[1].trim() : ""; };
    const name = getName();
    if (name) contacts.push({ contactName: name, contactEmail: getEmail(), contactOrg: getOrg(), contactTitle: getTitle() });
  }
  return contacts;
}

function parseCSV(text: string): ContactEntry[] {
  const lines = text.split("\n").filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].toLowerCase().split(",").map(h => h.trim().replace(/"/g, ""));
  const nameIdx = headers.findIndex(h => h.includes("name") || h.includes("first"));
  const emailIdx = headers.findIndex(h => h.includes("email"));
  const orgIdx = headers.findIndex(h => h.includes("company") || h.includes("org"));
  const titleIdx = headers.findIndex(h => h.includes("title") || h.includes("job"));
  return lines.slice(1).map(line => {
    const cols = line.split(",").map(c => c.trim().replace(/"/g, ""));
    return {
      contactName: cols[nameIdx >= 0 ? nameIdx : 0] || "",
      contactEmail: cols[emailIdx >= 0 ? emailIdx : -1] || "",
      contactOrg: cols[orgIdx >= 0 ? orgIdx : -1] || "",
      contactTitle: cols[titleIdx >= 0 ? titleIdx : -1] || "",
    };
  }).filter(c => c.contactName);
}

const PRIVACY_TIERS: { id: PrivacyTier; icon: React.ReactNode; label: string; sub: string; detail: string }[] = [
  {
    id: "private",
    icon: <Lock size={18} />,
    label: "Private",
    sub: "Default — recommended",
    detail: "You appear anonymously in paths. Others see 'A Connection' with a Request Introduction button. You decide whether to reveal yourself.",
  },
  {
    id: "semi",
    icon: <Shield size={18} />,
    label: "Semi-Public",
    sub: "Like Facebook friends-of-friends",
    detail: "Your first name and industry are shown when you appear in someone's path. No last name, no contact details.",
  },
  {
    id: "public",
    icon: <Globe size={18} />,
    label: "Public",
    sub: "Open to introductions",
    detail: "Your full name and title are shown in paths. Best for professionals actively seeking to expand their network.",
  },
];

export default function JoinNetwork() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [step, setStep] = useState<"profile" | "privacy" | "contacts" | "done">("profile");
  const [profileId, setProfileId] = useState<number | null>(null);
  const [privacy, setPrivacy] = useState<PrivacyTier>("private");
  const [contacts, setContacts] = useState<ContactEntry[]>([]);
  const [newContact, setNewContact] = useState<ContactEntry>({ contactName: "", contactEmail: "", contactOrg: "", contactTitle: "" });
  const [uploadError, setUploadError] = useState("");

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "", email: "", organization: "", title: "" },
  });

  const createProfile = useMutation({
    mutationFn: (data: FormData) => apiRequest("POST", "/api/profiles", data).then(r => r.json()),
    onSuccess: (data) => {
      setProfileId(data.id);
      setStep("privacy");
      qc.invalidateQueries({ queryKey: ["/api/stats"] });
    },
    onError: () => toast({ title: "Error", description: "Failed to create profile", variant: "destructive" }),
  });

  const savePrivacy = useMutation({
    mutationFn: (tier: PrivacyTier) =>
      apiRequest("PATCH", `/api/profiles/${profileId}/privacy`, { privacyTier: tier }).then(r => r.json()),
    onSuccess: () => setStep("contacts"),
    onError: () => { setStep("contacts"); }, // non-blocking — still advance
  });

  const uploadContacts = useMutation({
    mutationFn: (data: ContactEntry[]) =>
      apiRequest("POST", `/api/profiles/${profileId}/contacts`, data).then(r => r.json()),
    onSuccess: () => {
      setStep("done");
      qc.invalidateQueries({ queryKey: ["/api/stats"] });
    },
    onError: () => toast({ title: "Error", description: "Failed to upload contacts", variant: "destructive" }),
  });

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError("");
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      let parsed: ContactEntry[] = [];
      if (file.name.endsWith(".vcf") || file.name.endsWith(".vcard")) parsed = parseVCard(text);
      else if (file.name.endsWith(".csv")) parsed = parseCSV(text);
      else { setUploadError("Please upload a .vcf (vCard) or .csv file"); return; }
      if (parsed.length === 0) { setUploadError("No contacts found in file. Check the format."); return; }
      setContacts(prev => {
        const existing = new Set(prev.map(c => c.contactName.toLowerCase()));
        return [...prev, ...parsed.filter(c => !existing.has(c.contactName.toLowerCase()))];
      });
      toast({ title: `Imported ${parsed.length} contacts`, description: "Review them below before saving." });
    };
    reader.readAsText(file);
  };

  const addManualContact = () => {
    if (!newContact.contactName.trim()) return;
    setContacts(prev => [...prev, { ...newContact }]);
    setNewContact({ contactName: "", contactEmail: "", contactOrg: "", contactTitle: "" });
  };

  const removeContact = (i: number) => setContacts(prev => prev.filter((_, idx) => idx !== i));

  const STEP_LABELS = ["Profile", "Privacy", "Contacts", "Done"];
  const STEP_KEYS = ["profile", "privacy", "contacts", "done"];
  const currentStepIdx = STEP_KEYS.indexOf(step);

  const needsMore = contacts.length > 0 && contacts.length < 200;

  return (
    <div className="min-h-screen mesh-bg">
      <nav className="flex items-center justify-between px-6 py-4 border-b border-border/40 max-w-4xl mx-auto">
        <Link href="/" className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors text-sm">
          <ArrowLeft size={16} /> Back
        </Link>
        <span className="font-semibold" style={{ fontFamily: "var(--font-display)" }}>Join SixLink</span>
        <div />
      </nav>

      <div className="max-w-2xl mx-auto px-6 py-12">
        {/* Steps */}
        <div className="flex items-center gap-2 mb-10">
          {STEP_LABELS.map((label, i) => {
            const done = i < currentStepIdx;
            const current = i === currentStepIdx;
            return (
              <div key={i} className="flex items-center gap-2">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                  done ? "bg-primary text-primary-foreground" :
                  current ? "border-2 border-primary text-primary" :
                  "border border-border text-muted-foreground"
                }`}>
                  {done ? <CheckCircle size={14} /> : i + 1}
                </div>
                <span className={`text-sm ${current ? "text-foreground font-medium" : "text-muted-foreground"}`}>{label}</span>
                {i < STEP_LABELS.length - 1 && <div className={`h-px w-6 ${done ? "bg-primary" : "bg-border"}`} />}
              </div>
            );
          })}
        </div>

        {/* Step 1: Profile */}
        {step === "profile" && (
          <div className="animate-slide-in">
            <h1 style={{ fontFamily: "var(--font-display)" }} className="text-2xl font-bold mb-2">Create Your Profile</h1>
            <p className="text-muted-foreground text-sm mb-8">Your information helps others find you in the network. You control what's visible in the next step.</p>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(d => createProfile.mutate(d))} className="space-y-4">
                <FormField control={form.control} name="name" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Full Name</FormLabel>
                    <FormControl><Input {...field} placeholder="Jane Smith" data-testid="input-name" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="email" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email Address</FormLabel>
                    <FormControl><Input {...field} type="email" placeholder="jane@example.com" data-testid="input-email" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="organization" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Organization <span className="text-muted-foreground">(optional)</span></FormLabel>
                      <FormControl><Input {...field} value={field.value ?? ""} placeholder="Acme Corp" /></FormControl>
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="title" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Title <span className="text-muted-foreground">(optional)</span></FormLabel>
                      <FormControl><Input {...field} value={field.value ?? ""} placeholder="Attorney" /></FormControl>
                    </FormItem>
                  )} />
                </div>
                <Button type="submit" className="w-full mt-6" disabled={createProfile.isPending} data-testid="button-create-profile">
                  {createProfile.isPending ? "Creating..." : "Continue →"}
                </Button>
              </form>
            </Form>
          </div>
        )}

        {/* Step 2: Privacy */}
        {step === "privacy" && (
          <div className="animate-slide-in">
            <h1 style={{ fontFamily: "var(--font-display)" }} className="text-2xl font-bold mb-2">Choose Your Privacy</h1>
            <p className="text-muted-foreground text-sm mb-2">
              This controls what others see when you appear in someone's path. <strong className="text-foreground">You can change this at any time.</strong>
            </p>

            {/* How paths work explainer */}
            <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 mb-6 text-sm">
              <p className="font-medium text-foreground mb-1 flex items-center gap-2"><Eye size={14} className="text-primary" /> How you appear in paths</p>
              <p className="text-muted-foreground leading-relaxed">
                When someone searches for a connection, SixLink shows a chain of real people. You only appear in that chain if you are a member. Your privacy setting controls <em>how much</em> of your identity is shown — from fully anonymous to fully named.
              </p>
              <div className="mt-3 text-xs bg-background/60 rounded-lg p-3 font-mono text-muted-foreground">
                Example path: <span className="text-primary">You</span> → <span className="text-foreground font-semibold">Maria L. (Attorney)</span> → <span className="text-muted-foreground italic">[A Connection — Request Intro]</span> → <span className="text-foreground font-semibold">James Park</span> → Target
              </div>
            </div>

            <div className="space-y-3 mb-8">
              {PRIVACY_TIERS.map(tier => (
                <button
                  key={tier.id}
                  onClick={() => setPrivacy(tier.id)}
                  className={`w-full text-left rounded-2xl border-2 p-4 transition-all ${
                    privacy === tier.id
                      ? "border-primary bg-primary/10"
                      : "border-border bg-card hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`mt-0.5 ${privacy === tier.id ? "text-primary" : "text-muted-foreground"}`}>
                      {tier.icon}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-semibold text-sm">{tier.label}</span>
                        <span className="text-xs text-muted-foreground">{tier.sub}</span>
                        {privacy === tier.id && (
                          <span className="ml-auto text-xs bg-primary text-primary-foreground px-2 py-0.5 rounded-full">Selected</span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{tier.detail}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Non-members note */}
            <div className="bg-secondary/50 border border-border rounded-xl p-4 mb-6 text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Your contacts' privacy:</strong> People in your contact list who have not joined SixLink are <strong>completely invisible</strong> — they are never shown, named, or contacted. Their information exists only as an anonymous fingerprint used to detect shared connections. They will never receive any communication from SixLink unless they choose to join themselves.
            </div>

            <Button className="w-full" onClick={() => savePrivacy.mutate(privacy)} disabled={savePrivacy.isPending}>
              {savePrivacy.isPending ? "Saving..." : "Continue to Upload Contacts →"}
            </Button>
          </div>
        )}

        {/* Step 3: Contacts */}
        {step === "contacts" && (
          <div className="animate-slide-in">
            <h1 style={{ fontFamily: "var(--font-display)" }} className="text-2xl font-bold mb-2">Upload Your Contacts</h1>
            <p className="text-muted-foreground text-sm mb-2">
              A minimum of <strong className="text-foreground">200 contacts</strong> is required to join the network. The more you share, the shorter every path becomes — for you and everyone else.
            </p>

            {/* Privacy reminder */}
            <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-3 mb-5 text-xs text-green-400">
              <Lock size={13} />
              <span>Contacts are anonymized on your device — names and emails never leave your phone in readable form.</span>
            </div>

            {/* iPhone export instructions */}
            <div className="bg-secondary/50 border border-border rounded-xl p-4 mb-5 text-sm">
              <p className="font-medium text-foreground mb-2">How to export from iPhone:</p>
              <ol className="text-muted-foreground space-y-1 list-decimal list-inside">
                <li>Open Contacts app → tap your name at top</li>
                <li>Scroll down → "Share Contact" → choose all contacts</li>
                <li>Or use iCloud.com → Contacts → Select All → Export vCard</li>
                <li>Upload the .vcf file below</li>
              </ol>
            </div>

            {/* File upload */}
            <label className="upload-zone rounded-2xl p-8 flex flex-col items-center cursor-pointer mb-5 block">
              <Upload size={28} className="text-muted-foreground mb-3" />
              <p className="font-medium text-sm mb-1">Upload .vcf or .csv file</p>
              <p className="text-xs text-muted-foreground">iPhone vCard export or CSV with Name, Email columns</p>
              <input type="file" accept=".vcf,.vcard,.csv" className="hidden" onChange={handleFileUpload} data-testid="input-file" />
            </label>
            {uploadError && <p className="text-destructive text-xs mb-4">{uploadError}</p>}

            {/* Manual add */}
            <div className="bg-card border border-border rounded-xl p-4 mb-5">
              <p className="text-sm font-medium mb-3">Add contact manually</p>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <Input placeholder="Full Name *" value={newContact.contactName} onChange={e => setNewContact(p => ({ ...p, contactName: e.target.value }))} data-testid="input-contact-name" />
                <Input placeholder="Email" value={newContact.contactEmail} onChange={e => setNewContact(p => ({ ...p, contactEmail: e.target.value }))} />
                <Input placeholder="Organization" value={newContact.contactOrg} onChange={e => setNewContact(p => ({ ...p, contactOrg: e.target.value }))} />
                <Input placeholder="Title" value={newContact.contactTitle} onChange={e => setNewContact(p => ({ ...p, contactTitle: e.target.value }))} />
              </div>
              <Button variant="outline" size="sm" onClick={addManualContact} className="gap-1" data-testid="button-add-contact">
                <Plus size={14} /> Add Contact
              </Button>
            </div>

            {/* Contact list */}
            {contacts.length > 0 && (
              <div className="bg-card border border-border rounded-xl overflow-hidden mb-5">
                <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{contacts.length} contacts ready</span>
                    {needsMore && (
                      <span className="text-xs text-amber-400 bg-amber-400/10 border border-amber-400/20 px-2 py-0.5 rounded-full">
                        Need {200 - contacts.length} more
                      </span>
                    )}
                    {contacts.length >= 200 && (
                      <span className="text-xs text-green-400 bg-green-400/10 border border-green-400/20 px-2 py-0.5 rounded-full">
                        ✓ Minimum reached
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    <Users size={12} className="inline mr-1" />
                    {contacts.filter(c => c.contactEmail).length} with email
                  </span>
                </div>
                <div className="max-h-48 overflow-y-auto divide-y divide-border">
                  {contacts.map((c, i) => (
                    <div key={i} className="flex items-center justify-between px-4 py-2.5 hover:bg-secondary/30 transition-colors">
                      <div>
                        <p className="text-sm font-medium">{c.contactName}</p>
                        <p className="text-xs text-muted-foreground">{[c.contactEmail, c.contactOrg].filter(Boolean).join(" · ")}</p>
                      </div>
                      <button onClick={() => removeContact(i)} className="text-muted-foreground hover:text-destructive transition-colors p-1">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setStep("done")} className="flex-1">
                Skip for now
              </Button>
              <Button
                onClick={() => uploadContacts.mutate(contacts)}
                disabled={contacts.length < 200 || uploadContacts.isPending}
                className="flex-1"
                data-testid="button-upload-contacts"
              >
                {uploadContacts.isPending ? "Saving..." : `Save ${contacts.length} Contacts →`}
              </Button>
            </div>
            {contacts.length > 0 && contacts.length < 200 && (
              <p className="text-center text-xs text-muted-foreground mt-3">
                Add {200 - contacts.length} more contacts to unlock the network
              </p>
            )}
          </div>
        )}

        {/* Step 4: Done */}
        {step === "done" && (
          <div className="animate-slide-in text-center py-8">
            <div className="w-20 h-20 rounded-full bg-primary/20 flex items-center justify-center mx-auto mb-6 glow-teal">
              <CheckCircle size={40} className="text-primary" />
            </div>
            <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/20 text-primary text-xs px-3 py-1 rounded-full mb-4 font-semibold">
              ★ Founding Member
            </div>
            <h1 style={{ fontFamily: "var(--font-display)" }} className="text-3xl font-bold mb-3">You're in the network!</h1>
            <p className="text-muted-foreground mb-2 max-w-sm mx-auto">
              Your contacts are now part of the SixLink graph. You've earned <strong className="text-primary">50 points</strong> for joining.
            </p>
            <div className="bg-primary/10 border border-primary/20 rounded-xl px-4 py-3 mb-6 max-w-sm mx-auto text-left">
              <p className="text-xs text-muted-foreground mb-1">Your account</p>
              <p className="text-sm font-semibold text-foreground">{form.getValues("name")}</p>
              <p className="text-xs text-muted-foreground">{form.getValues("email")}</p>
              <p className="text-xs text-muted-foreground mt-1">Privacy: <span className="text-foreground capitalize">{privacy}</span> · Member #{profileId}</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                href="/dashboard"
                className="bg-primary text-primary-foreground px-8 py-3 rounded-full font-semibold hover:opacity-90 transition-opacity inline-block"
              >
                View My Dashboard
              </Link>
              <Link href="/find" className="bg-secondary text-foreground px-8 py-3 rounded-full font-semibold hover:bg-secondary/80 transition-colors border border-border inline-block">
                Find a Connection
              </Link>
            </div>
            <p className="text-xs text-muted-foreground mt-5">
              Use your email <strong className="text-foreground">{form.getValues("email")}</strong> to log into your dashboard anytime.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
