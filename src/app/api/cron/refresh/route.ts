import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase-admin";
import { decryptServer } from "@/lib/crypto-server";
import { Resend } from "resend";

// Protect the endpoint with a secret
const CRON_SECRET = process.env.CRON_SECRET;
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const FROM_EMAIL = process.env.FROM_EMAIL || "FIREWatch <noreply@firewatch.app>";

const STATUS_MAP: Record<number, string> = {
  0: "N/A",
  1: "Introduced",
  2: "Engrossed",
  3: "Enrolled",
  4: "Passed",
  5: "Vetoed",
  6: "Failed",
};

function statusLabel(code: number): string {
  return STATUS_MAP[code] || `Status ${code}`;
}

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

async function fetchBillFromLegiscan(apiKey: string, billId: number) {
  const res = await fetch(
    `https://api.legiscan.com/?key=${apiKey}&op=getBill&id=${billId}`
  );
  if (!res.ok) throw new Error(`LegiScan API error: ${res.status}`);
  const data = await res.json();
  if (data.status === "ERROR") throw new Error(data.alert?.message || "API error");
  return data.bill;
}

export async function GET(request: Request) {
  // Verify the request is authorized
  const authHeader = request.headers.get("authorization");
  if (CRON_SECRET && authHeader !== `Bearer ${CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getAdminDb();
  const resend = RESEND_API_KEY ? new Resend(RESEND_API_KEY) : null;

  const usersSnapshot = await db.collection("users").listDocuments();
  let totalUsersProcessed = 0;
  let totalEmailsSent = 0;

  for (const userDoc of usersSnapshot) {
    const uid = userDoc.id;

    try {
      // Check notification preferences
      const prefsDoc = await db.doc(`users/${uid}/settings/preferences`).get();
      const prefs = prefsDoc.data() || {};
      const emailNotifications = prefs.emailNotifications === true; // default opt-out
      const notificationEmail = prefs.notificationEmail || "";

      // Get the user's LegiScan API key
      const keysDoc = await db.doc(`users/${uid}/settings/apiKeys`).get();
      const keysData = keysDoc.data();
      if (!keysData?.legiscan) continue;

      const legiscanKey = decryptServer(keysData.legiscan, uid);
      if (!legiscanKey) continue;

      // Get all tracked bills
      const billsSnapshot = await db.collection(`users/${uid}/bills`).get();
      const changes: BillChange[] = [];

      for (const billDoc of billsSnapshot.docs) {
        const bill = billDoc.data();
        if (!bill.tracked || !bill.legiscanBillId) continue;

        try {
          const fresh = await fetchBillFromLegiscan(legiscanKey, bill.legiscanBillId);
          const newStatus = statusLabel(fresh.status);
          const statusChanged = bill.status !== newStatus && newStatus !== "N/A";
          const newAction = fresh.last_action || "";
          const oldAction = bill.lastAction || "";
          const actionChanged = oldAction !== newAction && newAction !== "" && newAction !== "N/A";

          if (statusChanged || actionChanged) {
            changes.push({
              billNumber: bill.billNumber,
              state: bill.state,
              title: bill.title,
              oldStatus: bill.status || "Unknown",
              newStatus,
              statusChanged,
              oldAction: bill.lastAction || "",
              newAction: fresh.last_action || "",
              actionChanged,
            });
          }

          // Update bill in Firestore
          await billDoc.ref.update({
            status: newStatus,
            lastAction: fresh.last_action || null,
            lastActionDate: fresh.last_action_date || null,
            title: fresh.title || null,
            description: fresh.description || null,
            sponsors: fresh.sponsors?.map((s: { name: string }) => s.name) || null,
            subjects: fresh.subjects?.map((s: { subject_name: string }) => s.subject_name) || null,
            lastChecked: new Date().toISOString(),
          });

          // Rate limit: 250ms between API calls
          await new Promise((r) => setTimeout(r, 250));
        } catch (err) {
          console.error(`Failed to refresh bill ${bill.billNumber} for user ${uid}:`, err);
        }
      }

      totalUsersProcessed++;

      // Send email if there are changes and user has notifications enabled
      if (changes.length > 0 && emailNotifications && notificationEmail && resend) {
        try {
          const html = buildEmailHtml(changes);
          await resend.emails.send({
            from: FROM_EMAIL,
            to: notificationEmail,
            subject: `FIREWatch: ${changes.length} bill update${changes.length > 1 ? "s" : ""} today`,
            html,
          });
          totalEmailsSent++;
        } catch (err) {
          console.error(`Failed to send email to ${notificationEmail}:`, err);
        }
      }
    } catch (err) {
      console.error(`Failed to process user ${uid}:`, err);
    }
  }

  return NextResponse.json({
    success: true,
    usersProcessed: totalUsersProcessed,
    emailsSent: totalEmailsSent,
    timestamp: new Date().toISOString(),
  });
}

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
