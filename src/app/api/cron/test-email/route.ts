import { NextResponse } from "next/server";
import { Resend } from "resend";

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const FROM_EMAIL = process.env.FROM_EMAIL || "FIREWatch <onboarding@resend.dev>";

interface BillChange {
  billNumber: string;
  state: string;
  title: string;
  oldStatus: string;
  newStatus: string;
  statusChanged: boolean;
  oldAction: string;
  newAction: string;
  actionChanged: boolean;
}

// Sample data to preview the email
const SAMPLE_CHANGES: BillChange[] = [
  {
    billNumber: "SB574",
    state: "CA",
    title: "Artificial Intelligence Training Data Transparency Act",
    oldStatus: "Introduced",
    newStatus: "Engrossed",
    statusChanged: true,
    oldAction: "Referred to Com. on JUD.",
    newAction: "Read second time. Ordered to third reading.",
    actionChanged: true,
  },
  {
    billNumber: "HB1503",
    state: "FL",
    title: "Regulation of Artificial Intelligence in Government",
    oldStatus: "Introduced",
    newStatus: "Introduced",
    statusChanged: false,
    oldAction: "Filed",
    newAction: "Now in State Affairs Committee",
    actionChanged: true,
  },
  {
    billNumber: "S09005",
    state: "NY",
    title: "AI Content Labeling and Disclosure Requirements",
    oldStatus: "Introduced",
    newStatus: "Passed",
    statusChanged: true,
    oldAction: "Referred to Internet and Technology",
    newAction: "Passed Senate",
    actionChanged: true,
  },
];

function buildEmailHtml(changes: BillChange[]): string {
  const rows = changes
    .map(
      (c) => `
      <tr>
        <td style="padding: 12px; border-bottom: 1px solid #e5e5e5;">
          <strong>${c.state} ${c.billNumber}</strong>
        </td>
        <td style="padding: 12px; border-bottom: 1px solid #e5e5e5;">
          ${c.title}
        </td>
        <td style="padding: 12px; border-bottom: 1px solid #e5e5e5;">
          ${c.statusChanged ? `<span style="color: #dc2626;">${c.oldStatus} &rarr; ${c.newStatus}</span>` : c.newStatus}
        </td>
        <td style="padding: 12px; border-bottom: 1px solid #e5e5e5;">
          ${c.actionChanged ? `<em>${c.newAction}</em>` : "&mdash;"}
        </td>
      </tr>`
    )
    .join("");

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 700px; margin: 0 auto;">
      <div style="background: #F5F2EC; padding: 24px; border-radius: 8px 8px 0 0;">
        <h1 style="margin: 0; font-size: 20px; color: #1a1a1a;">
          FIREWatch Daily Digest
        </h1>
        <p style="margin: 8px 0 0; color: #666; font-size: 14px;">
          ${changes.length} bill${changes.length > 1 ? "s" : ""} updated &mdash; ${new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "America/New_York" })}
        </p>
      </div>
      <table style="width: 100%; border-collapse: collapse; background: white;">
        <thead>
          <tr style="background: #f9f9f9;">
            <th style="padding: 12px; text-align: left; font-size: 12px; text-transform: uppercase; color: #888;">Bill</th>
            <th style="padding: 12px; text-align: left; font-size: 12px; text-transform: uppercase; color: #888;">Title</th>
            <th style="padding: 12px; text-align: left; font-size: 12px; text-transform: uppercase; color: #888;">Status</th>
            <th style="padding: 12px; text-align: left; font-size: 12px; text-transform: uppercase; color: #888;">Latest Action</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
      <div style="padding: 16px; text-align: center; color: #999; font-size: 12px;">
        <p>You're receiving this because you have bill tracking notifications enabled in FIREWatch.</p>
        <p>Log in to manage your notification preferences.</p>
      </div>
    </div>
  `;
}

/**
 * GET  /api/cron/test-email          → renders the email HTML in the browser (preview)
 * GET  /api/cron/test-email?send=you@email.com  → actually sends to that address via Resend
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const sendTo = searchParams.get("send");
  const html = buildEmailHtml(SAMPLE_CHANGES);

  // If ?send=email provided, actually send the email
  if (sendTo) {
    if (!RESEND_API_KEY) {
      return NextResponse.json(
        { error: "RESEND_API_KEY not configured. Add it to your environment variables." },
        { status: 500 }
      );
    }

    const resend = new Resend(RESEND_API_KEY);
    try {
      const result = await resend.emails.send({
        from: FROM_EMAIL,
        to: sendTo,
        subject: `[TEST] FIREWatch: 3 bill updates today`,
        html,
      });
      return NextResponse.json({ success: true, id: result.data?.id, sentTo: sendTo });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to send" },
        { status: 500 }
      );
    }
  }

  // Otherwise, just render the HTML for browser preview
  return new NextResponse(html, {
    headers: { "Content-Type": "text/html" },
  });
}
