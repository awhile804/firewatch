// LegiScan API helper functions

export const US_STATES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri",
  MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio",
  OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
  SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
  VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  DC: "District of Columbia", US: "Federal",
};

export interface LegiscanBill {
  bill_id: number;
  bill_number: string;
  title: string;
  description?: string;
  state: string;
  session_id: number;
  status: number;
  status_desc?: string;
  last_action: string;
  last_action_date: string;
  url: string;
  text_url?: string;
  sponsors?: Array<{ name: string }>;
  subjects?: Array<{ subject_name: string }>;
}

export interface LegiscanSearchResult {
  relevance: number;
  bill_id: number;
  bill_number: string;
  title: string;
  state: string;
  text_url?: string;
  last_action: string;
  last_action_date: string;
  url: string;
}

const STATUS_MAP: Record<number, string> = {
  0: "N/A",
  1: "Introduced",
  2: "Engrossed",
  3: "Enrolled",
  4: "Passed",
  5: "Vetoed",
  6: "Failed",
};

export function statusLabel(code: number): string {
  return STATUS_MAP[code] || `Status ${code}`;
}

export async function legiscanSearch(
  apiKey: string,
  query: string,
  state?: string,
  year?: number
): Promise<LegiscanSearchResult[]> {
  const params: Record<string, string> = { query };
  if (state && state !== "ALL") params.state = state;
  if (year) params.year = String(year);

  const res = await fetch("/api/legiscan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey, op: "search", params }),
  });

  const data = await res.json();

  if (data.status === "ERROR") {
    throw new Error(data.alert?.message || "LegiScan search failed");
  }

  const searchresult = data.searchresult;
  if (!searchresult) return [];

  // searchresult has numeric keys for results + summary key
  const results: LegiscanSearchResult[] = [];
  for (const key of Object.keys(searchresult)) {
    if (key === "summary") continue;
    const item = searchresult[key];
    if (item && item.bill_id) {
      results.push(item);
    }
  }

  return results;
}

export async function legiscanGetBill(
  apiKey: string,
  billId: number
): Promise<LegiscanBill> {
  const res = await fetch("/api/legiscan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey, op: "getBill", params: { id: String(billId) } }),
  });

  const data = await res.json();

  if (data.status === "ERROR") {
    throw new Error(data.alert?.message || "LegiScan getBill failed");
  }

  return data.bill;
}

export async function legiscanGetBillText(
  apiKey: string,
  docId: number
): Promise<string> {
  const res = await fetch("/api/legiscan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey, op: "getBillText", params: { id: String(docId) } }),
  });

  const data = await res.json();

  if (data.status === "ERROR") {
    throw new Error(data.alert?.message || "LegiScan getBillText failed");
  }

  // LegiScan returns base64-encoded text
  const text = data.text;
  if (text?.doc) {
    try {
      return atob(text.doc);
    } catch {
      return text.doc;
    }
  }

  return "";
}

export async function analyzeBill(
  openaiKey: string,
  billTitle: string,
  billDescription?: string,
  billText?: string
): Promise<{
  relevanceScore: number;
  concerns: string[];
  summary: string;
  flaggedProvisions: string[];
}> {
  const res = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      apiKey: openaiKey,
      billTitle,
      billDescription,
      billText,
    }),
  });

  const data = await res.json();

  if (data.error) {
    throw new Error(data.error);
  }

  return data;
}

// ─── State from hostname ───────────────────────────────────────────

const STATE_HOSTS: Record<string, string> = {
  "flsenate.gov": "FL", "myfloridahouse.gov": "FL",
  "leginfo.legislature.ca.gov": "CA",
  "nysenate.gov": "NY", "assembly.state.ny.us": "NY",
  "capitol.texas.gov": "TX",
  "ilga.gov": "IL",
  "legislature.state.al.us": "AL", "akleg.gov": "AK", "azleg.gov": "AZ",
  "arkleg.state.ar.us": "AR", "leg.colorado.gov": "CO", "cga.ct.gov": "CT",
  "legis.delaware.gov": "DE", "legis.ga.gov": "GA", "capitol.hawaii.gov": "HI",
  "legislature.idaho.gov": "ID", "iga.in.gov": "IN", "legis.iowa.gov": "IA",
  "kslegislature.gov": "KS", "legislature.ky.gov": "KY", "legis.la.gov": "LA",
  "legislature.maine.gov": "ME", "mgaleg.maryland.gov": "MD", "malegislature.gov": "MA",
  "legislature.mi.gov": "MI", "revisor.mn.gov": "MN", "legislature.ms.gov": "MS",
  "moga.mo.gov": "MO", "laws.leg.mt.gov": "MT", "nebraskalegislature.gov": "NE",
  "leg.state.nv.us": "NV", "gencourt.state.nh.us": "NH", "njleg.state.nj.us": "NJ",
  "nmlegis.gov": "NM", "ncleg.gov": "NC", "ndlegis.gov": "ND",
  "legislature.ohio.gov": "OH", "oklegislature.gov": "OK",
  "olis.oregonlegislature.gov": "OR", "legis.state.pa.us": "PA",
  "webserver.rilegislature.gov": "RI", "scstatehouse.gov": "SC",
  "sdlegislature.gov": "SD", "capitol.tn.gov": "TN",
  "le.utah.gov": "UT", "legislature.vermont.gov": "VT", "lis.virginia.gov": "VA",
  "leg.wa.gov": "WA", "wvlegislature.gov": "WV", "legis.wisconsin.gov": "WI",
  "wyoleg.gov": "WY",
};

function stateFromHost(host: string): string | null {
  for (const [domain, st] of Object.entries(STATE_HOSTS)) {
    if (host.includes(domain)) return st;
  }
  return null;
}

// ─── Input parsing ─────────────────────────────────────────────────

export function parseBillInput(input: string): { state: string; billNumber: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // ── URL ──
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    const parts = u.pathname.split("/").filter(Boolean);

    // legiscan.com/FL/bill/S0482/2026 → already in LegiScan format
    if (host.includes("legiscan.com")) {
      const i = parts.indexOf("bill");
      if (i >= 1 && parts[i + 1]) {
        return { state: parts[i - 1].toUpperCase(), billNumber: parts[i + 1].toUpperCase() };
      }
    }

    // congress.gov/bill/118th-congress/house-bill/1234
    if (host.includes("congress.gov")) {
      const i = parts.indexOf("bill");
      if (i >= 0 && parts[i + 2]) {
        const type = parts[i + 2].replace(/-/g, " ").toUpperCase();
        const num = parts[i + 3] || "";
        return { state: "US", billNumber: `${type} ${num}`.trim() };
      }
    }

    // Any state legislature site
    const state = stateFromHost(host);
    if (state) {
      // Florida: flsenate.gov/Session/Bill/2026/482
      // The bill number is the LAST numeric segment. Senate site → S prefix, House → H prefix.
      if (state === "FL") {
        // Get ALL numbers from the path segments
        const nums = parts.filter((p) => /^\d+$/.test(p));
        // The last number is the bill number (482), earlier ones are year (2026)
        const billNum = nums[nums.length - 1];
        if (billNum) {
          const prefix = host.includes("myfloridahouse") ? "H" : "S";
          return { state: "FL", billNumber: `${prefix}${billNum.padStart(4, "0")}` };
        }
      }

      // Texas: capitol.texas.gov/BillLookup/History.aspx?Bill=HB1234
      const billParam = u.searchParams.get("Bill") || u.searchParams.get("bill");
      if (billParam) return { state, billNumber: billParam.toUpperCase() };

      // California: leginfo.legislature.ca.gov/...?bill_id=202520260SB1
      const billId = u.searchParams.get("bill_id");
      if (billId) {
        const m = billId.match(/(SB|AB|SCR|ACR|SJR|AJR|SR|AR)\d+$/);
        if (m) return { state, billNumber: m[0] };
      }

      // New York: nysenate.gov/legislation/bills/2025/S1234
      // Illinois: ilga.gov/...?DocNum=1234&DocTypeID=HB
      // Generic: look for bill-number-like patterns in URL path
      const urlText = u.pathname + " " + u.search;
      const m = urlText.toUpperCase().match(/\b(SB|HB|AB|SJR|HJR|SR|HR|SCR|HCR)\s*(\d+)\b/);
      if (m) return { state, billNumber: `${m[1]}${m[2]}` };
    }

    return null;
  } catch {
    // Not a URL — try plain text
  }

  // ── Plain text: "FL S0482", "FL SB 482", "CA AB1234" ──
  const m = trimmed.toUpperCase().match(
    /^([A-Z]{2})\s+(SB|HB|AB|SJR|HJR|SR|HR|SCR|HCR|S|H)\s*(\d+)$/
  );
  if (m) return { state: m[1], billNumber: `${m[2]}${m[3]}` };

  return null;
}

// ─── State-specific bill numbering conventions ────────────────────

/**
 * Bill numbering conventions by state.
 * 
 * Common patterns:
 * - Most states: No zero-padding (HB123, SB45)
 * - New York: 5-digit zero-padding (S09005, A00612)
 * - California: No zero-padding (SB1, AB123)
 * - Florida: 4-digit zero-padding (S0482, H1503)
 * - Texas: No zero-padding (HB1, SB123)
 * 
 * Prefixes vary by state:
 * - Senate: S, SB, Sen
 * - House: H, HB, HA (Assembly in some states: A, AB)
 * - Resolutions: SJR, HJR, SR, HR, SCR, HCR, SJR, AJR
 */
const STATE_BILL_CONVENTIONS: Record<string, { 
  zeroPadding?: number; 
  prefixes: string[];
  notes?: string;
}> = {
  NY: { zeroPadding: 5, prefixes: ["S", "A"], notes: "5-digit zero-padding, A for Assembly" },
  FL: { zeroPadding: 4, prefixes: ["S", "H", "SB", "HB"], notes: "4-digit zero-padding" },
  CA: { prefixes: ["SB", "AB", "SJR", "AJR", "SCR", "ACR"], notes: "AB for Assembly Bills" },
  TX: { prefixes: ["HB", "SB", "HJR", "SJR", "HR", "SR", "HCR", "SCR"], notes: "No zero-padding" },
  VA: { prefixes: ["HB", "SB", "HJR", "SJR"], notes: "No zero-padding" },
  PA: { prefixes: ["HB", "SB", "HR", "SR"], notes: "No zero-padding" },
  IL: { prefixes: ["HB", "SB", "HJR", "SJR"], notes: "No zero-padding" },
  OH: { prefixes: ["HB", "SB", "HJR", "SJR", "HCR", "SCR"], notes: "No zero-padding" },
  MI: { prefixes: ["HB", "SB", "HJR", "SJR", "HR", "SR"], notes: "No zero-padding" },
  GA: { prefixes: ["HB", "SB", "HR", "SR"], notes: "No zero-padding" },
  NC: { prefixes: ["HB", "SB", "HJR", "SJR"], notes: "No zero-padding" },
  NJ: { prefixes: ["A", "S", "AJR", "SJR", "ACR", "SCR"], notes: "A for Assembly" },
  WA: { prefixes: ["HB", "SB", "HJR", "SJR"], notes: "No zero-padding" },
  MA: { prefixes: ["H", "S", "HD", "SD"], notes: "H/S prefixes, HD/SD for documents" },
  AZ: { prefixes: ["HB", "SB", "HCR", "SCR", "HM", "SM"], notes: "HM/SM for memorials" },
  TN: { prefixes: ["HB", "SB", "HJR", "SJR"], notes: "No zero-padding" },
  IN: { prefixes: ["HB", "SB", "HJR", "SJR", "HCR", "SCR"], notes: "No zero-padding" },
  MO: { prefixes: ["HB", "SB", "HJR", "SJR", "HCR", "SCR"], notes: "No zero-padding" },
  MD: { prefixes: ["HB", "SB"], notes: "No zero-padding" },
  WI: { prefixes: ["AB", "SB", "AJR", "SJR"], notes: "AB for Assembly Bills" },
  MN: { prefixes: ["HF", "SF"], notes: "HF/SF (House/Senate File)" },
  CO: { prefixes: ["HB", "SB", "HJR", "SJR", "HCR", "SCR"], notes: "No zero-padding" },
  AL: { prefixes: ["HB", "SB"], notes: "No zero-padding" },
  SC: { prefixes: ["H", "S"], notes: "Simple H/S prefix" },
  LA: { prefixes: ["HB", "SB", "HCR", "SCR"], notes: "No zero-padding" },
  KY: { prefixes: ["HB", "SB", "HJR", "SJR", "HCR", "SCR"], notes: "No zero-padding" },
  OR: { prefixes: ["HB", "SB", "HJR", "SJR", "HCR", "SCR"], notes: "No zero-padding" },
  OK: { prefixes: ["HB", "SB", "HJR", "SJR"], notes: "No zero-padding" },
  CT: { prefixes: ["HB", "SB"], notes: "No zero-padding" },
  IA: { prefixes: ["HF", "SF", "HJR", "SJR"], notes: "HF/SF (House/Senate File)" },
  MS: { prefixes: ["HB", "SB"], notes: "No zero-padding" },
  AR: { prefixes: ["HB", "SB", "HJR", "SJR"], notes: "No zero-padding" },
  KS: { prefixes: ["HB", "SB", "HCR", "SCR"], notes: "No zero-padding" },
  UT: { prefixes: ["HB", "SB", "HJR", "SJR", "HCR", "SCR"], notes: "No zero-padding" },
  NV: { prefixes: ["AB", "SB", "AJR", "SJR", "ACR", "SCR"], notes: "AB for Assembly Bills" },
  NM: { prefixes: ["HB", "SB", "HJR", "SJR", "HM", "SM"], notes: "HM/SM for memorials" },
  WV: { prefixes: ["HB", "SB"], notes: "No zero-padding" },
  NE: { prefixes: ["LB", "LR"], notes: "Unicameral: LB (Legislative Bill), LR (Resolution)" },
  ID: { prefixes: ["H", "S", "HJR", "SJR", "HCR", "SCR"], notes: "Simple H/S prefix" },
  HI: { prefixes: ["HB", "SB", "HCR", "SCR"], notes: "No zero-padding" },
  NH: { prefixes: ["HB", "SB"], notes: "No zero-padding" },
  ME: { prefixes: ["HP", "SP", "LD"], notes: "HP/SP (House/Senate Paper), LD (Legislative Document)" },
  RI: { prefixes: ["H", "S"], notes: "Simple H/S prefix" },
  MT: { prefixes: ["HB", "SB", "HJ", "SJ"], notes: "HJ/SJ for joint resolutions" },
  DE: { prefixes: ["HB", "SB", "HCR", "SCR", "HJR", "SJR"], notes: "No zero-padding" },
  SD: { prefixes: ["HB", "SB", "HJR", "SJR", "HCR", "SCR"], notes: "No zero-padding" },
  ND: { prefixes: ["HB", "SB", "HCR", "SCR"], notes: "No zero-padding" },
  AK: { prefixes: ["HB", "SB", "HJR", "SJR"], notes: "No zero-padding" },
  VT: { zeroPadding: 4, prefixes: ["H", "S"], notes: "4-digit zero-padding (S0023)" },
  WY: { prefixes: ["HB", "SB", "HJ", "SJ"], notes: "HJ/SJ for joint resolutions" },
  DC: { prefixes: ["B", "R", "PR"], notes: "B (Bill), R (Resolution), PR (Proposed Resolution)" },
  US: { prefixes: ["HR", "S", "HJRES", "SJRES", "HCONRES", "SCONRES"], notes: "Federal bills" },
};

function normalizeBillNumber(state: string, billType: string, billNum: string): string[] {
  const convention = STATE_BILL_CONVENTIONS[state];
  const variants: string[] = [];
  const num = billNum.replace(/^0+/, ""); // Strip leading zeros
  const type = billType.toUpperCase();
  
  // Always try non-padded
  variants.push(`${type}${num}`);
  variants.push(`${type} ${num}`);
  
  // Try common padding lengths (3, 4, 5 digits) to handle all states
  // LegiScan may normalize differently than documented
  for (const padLength of [3, 4, 5]) {
    if (num.length <= padLength) {
      const padded = num.padStart(padLength, "0");
      variants.push(`${type}${padded}`);
      variants.push(`${type} ${padded}`);
    }
  }
  
  // If state has documented convention, prioritize that
  if (convention?.zeroPadding && !variants.includes(`${type}${num.padStart(convention.zeroPadding, "0")}`)) {
    const padded = num.padStart(convention.zeroPadding, "0");
    variants.push(`${type}${padded}`);
    variants.push(`${type} ${padded}`);
  }
  
  return [...new Set(variants)]; // Remove duplicates
}

// ─── LegiScan bill lookup by number (via getMasterList) ────────────

interface MasterListEntry {
  bill_id: number;
  number: string;
  title: string;
  last_action: string;
  last_action_date: string;
  url: string;
}

async function legiscanApi(
  apiKey: string,
  op: string,
  params: Record<string, string> = {}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
  const res = await fetch("/api/legiscan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey, op, params }),
  });
  return res.json();
}

async function getSessionList(
  apiKey: string,
  state: string
): Promise<Array<{ session_id: number; session_name: string; year_start: number; year_end: number }>> {
  const data = await legiscanApi(apiKey, "getSessionList", { state });
  if (data.status === "ERROR") throw new Error(data.alert?.message || "getSessionList failed");
  return data.sessions || [];
}

async function getMasterList(
  apiKey: string,
  sessionId: number
): Promise<MasterListEntry[]> {
  const data = await legiscanApi(apiKey, "getMasterList", { id: String(sessionId) });
  if (data.status === "ERROR") throw new Error(data.alert?.message || "getMasterList failed");
  const ml = data.masterlist;
  if (!ml) return [];
  const entries: MasterListEntry[] = [];
  for (const key of Object.keys(ml)) {
    if (key === "session") continue;
    const item = ml[key];
    if (item?.bill_id) entries.push(item);
  }
  return entries;
}

/**
 * Find a specific bill on LegiScan by state and bill number.
 *
 * Uses getSessionList → getMasterList → match by bill_number.
 * Tries multiple format variations to handle state-specific conventions
 * (e.g., NY S09005 vs S9005, FL S0482 vs SB482).
 */
export async function legiscanFindBill(
  apiKey: string,
  state: string,
  billNumber: string
): Promise<LegiscanSearchResult | null> {
  // Parse the bill number into type and number
  const match = billNumber.match(/^([A-Z]+)\s*(\d+)$/i);
  if (!match) return null;
  
  const billType = match[1];
  const billNum = match[2];
  
  // Generate all possible format variations for this state
  const variants = normalizeBillNumber(state, billType, billNum);
  
  // Also add the original input as-is
  variants.push(billNumber.replace(/\s+/g, "").toUpperCase());
  
  // Get sessions for this state (most recent first)
  const sessions = await getSessionList(apiKey, state);
  if (sessions.length === 0) return null;

  // Try the two most recent sessions
  for (const session of sessions.slice(0, 2)) {
    const bills = await getMasterList(apiKey, session.session_id);
    
    // Try each variant
    for (const variant of variants) {
      const normalized = variant.replace(/\s+/g, "").toUpperCase();
      const match = bills.find(
        (b) => b.number.replace(/\s+/g, "").toUpperCase() === normalized
      );
      
      if (match) {
        return {
          relevance: 100,
          bill_id: match.bill_id,
          bill_number: match.number,
          title: match.title,
          state,
          last_action: match.last_action,
          last_action_date: match.last_action_date,
          url: match.url,
        };
      }
    }
  }

  return null;
}
