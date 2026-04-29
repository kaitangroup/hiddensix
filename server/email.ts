/**
 * SixLink Email Service
 * ─────────────────────────────────────────────────────────────
 * All emails sent by the platform go through this module.
 * Currently: logs to console (development mode).
 * To activate SendGrid: set SENDGRID_API_KEY env variable.
 * One-line swap — no other code changes needed.
 *
 * From address: set SIXLINK_FROM_EMAIL env variable.
 * Default: noreply@sixlink.com
 */

const FROM = process.env.SIXLINK_FROM_EMAIL ?? "noreply@hiddensix.com";
const SENDGRID_KEY = process.env.SENDGRID_API_KEY;
const BASE_URL = process.env.SIXLINK_BASE_URL ?? "https://hiddensix.com";

interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

// ── Core send function ────────────────────────────────────────
async function sendEmail(payload: EmailPayload): Promise<void> {
  if (SENDGRID_KEY) {
    // SendGrid — active when API key is set
    const response = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${SENDGRID_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: payload.to }] }],
        from: { email: FROM, name: "SixLink — The Six Degrees Project" },
        subject: payload.subject,
        content: [
          { type: "text/plain", value: payload.text },
          { type: "text/html",  value: payload.html },
        ],
      }),
    });
    if (!response.ok) {
      const err = await response.text();
      console.error("[SixLink Email] SendGrid error:", err);
    } else {
      console.log(`[SixLink Email] Sent to ${payload.to}: ${payload.subject}`);
    }
  } else {
    // Development mode — log to console, no email sent
    console.log("\n──────────────────────────────────────────");
    console.log(`[SixLink Email — DEV MODE] (add SENDGRID_API_KEY to send for real)`);
    console.log(`To:      ${payload.to}`);
    console.log(`Subject: ${payload.subject}`);
    console.log(`Body:\n${payload.text}`);
    console.log("──────────────────────────────────────────\n");
  }
}

// ── Shared email wrapper ──────────────────────────────────────
function baseHtml(title: string, body: string): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <style>
    body { margin:0; padding:0; background:#0a0f1a; font-family: -apple-system, Arial, sans-serif; }
    .wrap { max-width:560px; margin:40px auto; background:#111827; border-radius:16px; overflow:hidden; border:1px solid #1f2937; }
    .hdr  { background:#0D1B2A; padding:28px 32px; border-bottom:2px solid #0E7C86; }
    .hdr h1 { margin:0; color:#fff; font-size:20px; font-weight:700; }
    .hdr p  { margin:4px 0 0; color:#6b7280; font-size:13px; }
    .body { padding:32px; color:#d1d5db; font-size:15px; line-height:1.6; }
    .body h2 { color:#fff; font-size:18px; margin:0 0 12px; }
    .body p  { margin:0 0 16px; }
    .btn  { display:inline-block; margin:8px 4px; padding:12px 24px; border-radius:50px; font-weight:700; font-size:15px; text-decoration:none; }
    .btn-primary { background:#0E7C86; color:#fff; }
    .btn-outline { background:transparent; border:1px solid #374151; color:#d1d5db; }
    .pts  { background:#0E7C861A; border:1px solid #0E7C8640; border-radius:12px; padding:14px 18px; margin:16px 0; color:#4AAFBA; font-weight:600; font-size:14px; }
    .ftr  { padding:20px 32px; border-top:1px solid #1f2937; color:#4b5563; font-size:12px; text-align:center; }
    .ftr a { color:#0E7C86; text-decoration:none; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hdr">
      <h1>SixLink</h1>
      <p>The Six Degrees Project</p>
    </div>
    <div class="body">${body}</div>
    <div class="ftr">
      SixLink — The Six Degrees Project &nbsp;·&nbsp;
      <a href="${BASE_URL}">hiddensix.com</a> &nbsp;·&nbsp;
      <a href="${BASE_URL}/terms">Terms of Use</a><br>
      You're receiving this because you're a SixLink member. 
      <a href="${BASE_URL}/unsubscribe">Unsubscribe</a>
    </div>
  </div>
</body>
</html>`;
}

// ── Email Templates ───────────────────────────────────────────

/**
 * Sent to the CONNECTOR when someone requests an intro through them.
 */
export async function sendIntroRequestEmail(params: {
  connectorEmail: string;
  connectorName: string;
  searcherName: string;
  targetName: string;
  message: string;
  requestId: number;
}) {
  const acceptUrl  = `${BASE_URL}/api/intro-token?id=${params.requestId}&action=approved`;
  const declineUrl = `${BASE_URL}/api/intro-token?id=${params.requestId}&action=declined`;

  const text = `Hi ${params.connectorName},

${params.searcherName} is looking to connect with ${params.targetName} through you on SixLink.

Their message: "${params.message}"

You can accept or decline this introduction request:
• Accept:  ${acceptUrl}
• Decline: ${declineUrl}

Accepting earns you +10 SixLink Points toward your reputation tier.
Making the introduction earns you +25 Points.
If it leads to a confirmed meeting: +50 Points.

The more introductions you make, the higher your tier — and the more likely other members will help YOU when you need an introduction.

— The SixLink Team
${BASE_URL}`;

  const html = baseHtml("Introduction Request — SixLink", `
    <h2>Someone wants an introduction through you</h2>
    <p><strong>${params.searcherName}</strong> is looking to connect with <strong>${params.targetName}</strong> and believes you can help.</p>
    ${params.message ? `<p style="font-style:italic; color:#9ca3af;">"${params.message}"</p>` : ""}
    <div class="pts">
      Accepting earns +10 pts &nbsp;·&nbsp; Making the intro earns +25 pts &nbsp;·&nbsp; Confirmed meeting: +50 pts
    </div>
    <p>The more introductions you make, the higher your reputation tier — and the more the community helps you in return.</p>
    <a href="${acceptUrl}" class="btn btn-primary">Accept — I Can Help</a>
    <a href="${declineUrl}" class="btn btn-outline">Decline</a>
    <p style="font-size:13px; color:#6b7280; margin-top:20px;">Or manage this request in your <a href="${BASE_URL}/dashboard" style="color:#0E7C86;">SixLink Dashboard</a>.</p>
  `);

  await sendEmail({ to: params.connectorEmail, subject: `SixLink: ${params.searcherName} needs an introduction to ${params.targetName}`, html, text });
}

/**
 * Sent to the SEARCHER when their request is accepted.
 */
export async function sendIntroAcceptedEmail(params: {
  searcherEmail: string;
  searcherName: string;
  connectorName: string;
  targetName: string;
}) {
  const text = `Hi ${params.searcherName},

Great news — ${params.connectorName} has accepted your introduction request to ${params.targetName}.

They will reach out to their contact on your behalf. You'll receive another notification once the introduction has been made.

Track your request status at: ${BASE_URL}/dashboard

— The SixLink Team`;

  const html = baseHtml("Introduction Accepted — SixLink", `
    <h2>Your introduction request was accepted</h2>
    <p><strong>${params.connectorName}</strong> has agreed to introduce you to <strong>${params.targetName}</strong>.</p>
    <p>They will reach out to their contact personally on your behalf. You'll receive another email once the introduction is made.</p>
    <a href="${BASE_URL}/dashboard" class="btn btn-primary">Track in Dashboard</a>
  `);

  await sendEmail({ to: params.searcherEmail, subject: `SixLink: Your introduction to ${params.targetName} was accepted`, html, text });
}

/**
 * Sent to the SEARCHER when the connector confirms they made the intro.
 */
export async function sendIntroMadeEmail(params: {
  searcherEmail: string;
  searcherName: string;
  connectorName: string;
  targetName: string;
  requestId: number;
}) {
  const confirmUrl = `${BASE_URL}/api/intro-token?id=${params.requestId}&action=confirmed`;

  const text = `Hi ${params.searcherName},

${params.connectorName} says they've introduced you to ${params.targetName}.

Did you receive this introduction?
• Yes, confirm it: ${confirmUrl}

Confirming rewards ${params.connectorName} with +50 SixLink Points for making the connection happen — and earns you +5 Points.

If you haven't heard anything yet, give it a day or two and then confirm in your dashboard.

— The SixLink Team`;

  const html = baseHtml("Introduction Made — SixLink", `
    <h2>Your introduction to ${params.targetName} has been made</h2>
    <p><strong>${params.connectorName}</strong> says they've introduced you to <strong>${params.targetName}</strong>.</p>
    <p>Please confirm you received this introduction. Confirming rewards ${params.connectorName} with <strong>+50 SixLink Points</strong> for making it happen.</p>
    <a href="${confirmUrl}" class="btn btn-primary">Yes — I Received This Introduction</a>
    <p style="font-size:13px; color:#6b7280; margin-top:16px;">Haven't heard anything yet? Give it a day, then confirm in your <a href="${BASE_URL}/dashboard" style="color:#0E7C86;">Dashboard</a>.</p>
  `);

  await sendEmail({ to: params.searcherEmail, subject: `SixLink: Confirm your introduction to ${params.targetName}`, html, text });
}

/**
 * Sent to the CONNECTOR confirming their points were awarded.
 */
export async function sendPointsAwardedEmail(params: {
  connectorEmail: string;
  connectorName: string;
  pointsEarned: number;
  action: string;
  totalPoints: number;
  tierTitle: string;
}) {
  const text = `Hi ${params.connectorName},

You just earned ${params.pointsEarned} SixLink Points for: ${params.action}

Your new total: ${params.totalPoints} points — ${params.tierTitle}

The more you give, the more the community gives back. Members with higher tiers receive priority help when they need an introduction.

View your dashboard: ${BASE_URL}/dashboard

— The SixLink Team`;

  const html = baseHtml("Points Awarded — SixLink", `
    <h2>+${params.pointsEarned} SixLink Points earned</h2>
    <p>Action: <strong>${params.action}</strong></p>
    <div class="pts">
      Your new total: ${params.totalPoints.toLocaleString()} points &nbsp;·&nbsp; Tier: ${params.tierTitle}
    </div>
    <p>The more introductions you make, the higher your tier — and the more the community prioritizes helping you in return.</p>
    <a href="${BASE_URL}/dashboard" class="btn btn-primary">View My Dashboard</a>
  `);

  await sendEmail({ to: params.connectorEmail, subject: `SixLink: +${params.pointsEarned} Points earned — ${params.tierTitle}`, html, text });
}

/**
 * Welcome email sent when a new member joins.
 */
export async function sendWelcomeEmail(params: {
  memberEmail: string;
  memberName: string;
  memberId: number;
  isFounding: boolean;
}) {
  const text = `Welcome to SixLink, ${params.memberName}!

${params.isFounding ? "You're a Founding Member — free lifetime access, no matter how valuable the network becomes." : "You've joined the Six Degrees Project."}

Your member ID: ${params.memberId}

What to do next:
1. Upload at least 200 contacts to activate your account
2. Search for anyone you want to meet
3. Make introductions to earn points and build your reputation

Every introduction you make earns you points. The more points you have, the more likely other members will help you when you need a connection.

Get started: ${BASE_URL}

— Roland Gary Jones
Founder, SixLink — The Six Degrees Project`;

  const html = baseHtml("Welcome to SixLink", `
    <h2>Welcome${params.isFounding ? ", Founding Member" : ""}!</h2>
    ${params.isFounding ? `<div class="pts">★ Founding Member — free lifetime access guaranteed</div>` : ""}
    <p>You're now part of The Six Degrees Project. Here's how to get the most out of it:</p>
    <p><strong>1.</strong> Upload at least 200 contacts to activate your account and power the network.</p>
    <p><strong>2.</strong> Search for anyone you want to meet — a CEO, celebrity, senator, or business contact.</p>
    <p><strong>3.</strong> Make introductions to earn SixLink Points and build your reputation tier.</p>
    <p style="font-size:13px; color:#9ca3af;">Your member ID: <strong style="color:#fff;">${params.memberId}</strong> — save this to access your dashboard.</p>
    <a href="${BASE_URL}/find" class="btn btn-primary">Find a Connection</a>
    <a href="${BASE_URL}/dashboard" class="btn btn-outline">My Dashboard</a>
    <p style="margin-top:24px; font-size:13px; color:#6b7280;">— Roland Gary Jones, Founder</p>
  `);

  await sendEmail({ to: params.memberEmail, subject: params.isFounding ? "Welcome, Founding Member — SixLink" : "Welcome to SixLink — The Six Degrees Project", html, text });
}
