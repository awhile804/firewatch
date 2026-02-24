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

// Parse plain text bill references like "FL SB 482", "FL S0482", "CA AB 1234"
export function parsePlainBillRef(text: string): { state: string; billNumber: string } | null {
  const t = text.trim().toUpperCase();
  // Match: STATE BILLTYPE NUMBER  e.g. "FL SB 482" or "FL S0482" or "CA AB1234"
  const match = t.match(/^([A-Z]{2})\s+(SB|HB|AB|SJR|HJR|SR|HR|SCR|HCR|S|H)\s*(\d+)$/i);
  if (match) {
    const state = match[1];
    const prefix = match[2];
    const num = match[3];
    return { state, billNumber: `${prefix}${num}` };
  }
  return null;
}

// Parse a state legislature URL to extract state and bill number
export function parseStateBillUrl(url: string): { state: string; billNumber: string } | null {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    const path = u.pathname;
    const parts = path.split("/").filter(Boolean);

    // LegiScan: https://legiscan.com/FL/bill/S0482/2026
    if (host.includes("legiscan.com")) {
      // parts = ["FL", "bill", "S0482", "2026"]
      const billIdx = parts.indexOf("bill");
      if (billIdx >= 0 && parts[billIdx - 1] && parts[billIdx + 1]) {
        return { state: parts[billIdx - 1].toUpperCase(), billNumber: parts[billIdx + 1] };
      }
    }

    // Florida: https://www.flsenate.gov/Session/Bill/2026/482
    // LegiScan uses S0482 (S + zero-padded to 4 digits) for senate, H0482 for house
    if (host.includes("flsenate.gov") || host.includes("myfloridahouse.gov")) {
      const billIdx = parts.indexOf("Bill") !== -1 ? parts.indexOf("Bill") : parts.indexOf("bill");
      if (billIdx >= 0 && parts[billIdx + 2]) {
        const num = parts[billIdx + 2];
        if (/^\d+$/.test(num)) {
          const prefix = host.includes("flsenate.gov") ? "S" : "H";
          const padded = num.padStart(4, "0");
          return { state: "FL", billNumber: `${prefix}${padded}` };
        }
        return { state: "FL", billNumber: num };
      }
    }

    // Congress.gov: https://www.congress.gov/bill/118th-congress/house-bill/1234
    if (host.includes("congress.gov")) {
      const billIdx = parts.indexOf("bill");
      if (billIdx >= 0 && parts[billIdx + 2]) {
        const type = parts[billIdx + 2].replace(/-/g, " ").toUpperCase();
        const num = parts[billIdx + 3] || "";
        return { state: "US", billNumber: `${type} ${num}`.trim() };
      }
    }

    // California: https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202520260SB1
    if (host.includes("leginfo.legislature.ca.gov")) {
      const billId = u.searchParams.get("bill_id");
      if (billId) {
        const match = billId.match(/(SB|AB|SCR|ACR|SJR|AJR|SR|AR)\d+$/);
        if (match) return { state: "CA", billNumber: match[0] };
      }
    }

    // New York: https://www.nysenate.gov/legislation/bills/2025/S1234
    if (host.includes("nysenate.gov")) {
      const last = parts[parts.length - 1];
      if (last && /^[SA]\d+/.test(last)) {
        return { state: "NY", billNumber: last };
      }
    }

    // Texas: https://capitol.texas.gov/BillLookup/History.aspx?LegSess=89R&Bill=HB1234
    if (host.includes("capitol.texas.gov")) {
      const bill = u.searchParams.get("Bill");
      if (bill) return { state: "TX", billNumber: bill };
    }

    // Illinois: https://www.ilga.gov/legislation/billstatus.asp?DocNum=1234&GESSION_ID=...&DocTypeID=HB
    if (host.includes("ilga.gov")) {
      const docNum = u.searchParams.get("DocNum");
      const docType = u.searchParams.get("DocTypeID");
      if (docNum && docType) return { state: "IL", billNumber: `${docType}${docNum}` };
    }

    // Generic fallback: try to extract a bill-number-like pattern from the URL
    const billPattern = /\b(SB|HB|AB|SJR|HJR|SR|HR|SCR|HCR|S|H)\s*(\d+)\b/i;
    const fullUrl = u.pathname + u.search;
    const match = fullUrl.match(billPattern);
    if (match) {
      // Try to guess state from hostname
      const stateFromHost = guessStateFromHost(host);
      if (stateFromHost) {
        return { state: stateFromHost, billNumber: `${match[1].toUpperCase()} ${match[2]}` };
      }
    }

    return null;
  } catch {
    return null;
  }
}

function guessStateFromHost(host: string): string | null {
  const stateHosts: Record<string, string> = {
    "legislature.state.al.us": "AL", "akleg.gov": "AK", "azleg.gov": "AZ",
    "arkleg.state.ar.us": "AR", "leginfo.legislature.ca.gov": "CA",
    "leg.colorado.gov": "CO", "cga.ct.gov": "CT", "legis.delaware.gov": "DE",
    "flsenate.gov": "FL", "myfloridahouse.gov": "FL", "legis.ga.gov": "GA",
    "capitol.hawaii.gov": "HI", "legislature.idaho.gov": "ID", "ilga.gov": "IL",
    "iga.in.gov": "IN", "legis.iowa.gov": "IA", "kslegislature.gov": "KS",
    "legislature.ky.gov": "KY", "legis.la.gov": "LA", "legislature.maine.gov": "ME",
    "mgaleg.maryland.gov": "MD", "malegislature.gov": "MA", "legislature.mi.gov": "MI",
    "revisor.mn.gov": "MN", "legislature.ms.gov": "MS", "moga.mo.gov": "MO",
    "laws.leg.mt.gov": "MT", "nebraskalegislature.gov": "NE", "leg.state.nv.us": "NV",
    "gencourt.state.nh.us": "NH", "njleg.state.nj.us": "NJ", "nmlegis.gov": "NM",
    "nysenate.gov": "NY", "assembly.state.ny.us": "NY", "ncleg.gov": "NC",
    "ndlegis.gov": "ND", "legislature.ohio.gov": "OH", "oklegislature.gov": "OK",
    "olis.oregonlegislature.gov": "OR", "legis.state.pa.us": "PA",
    "webserver.rilegislature.gov": "RI", "scstatehouse.gov": "SC",
    "sdlegislature.gov": "SD", "capitol.tn.gov": "TN", "capitol.texas.gov": "TX",
    "le.utah.gov": "UT", "legislature.vermont.gov": "VT", "lis.virginia.gov": "VA",
    "leg.wa.gov": "WA", "wvlegislature.gov": "WV", "legis.wisconsin.gov": "WI",
    "wyoleg.gov": "WY",
  };
  for (const [domain, state] of Object.entries(stateHosts)) {
    if (host.includes(domain)) return state;
  }
  return null;
}

// Normalize bill number for comparison: strip spaces, uppercase
function normalizeBillNum(bn: string): string {
  return bn.replace(/\s+/g, "").toUpperCase();
}

// Check if a result matches the desired bill number (handles SB/S, HB/H variants)
function billNumberMatches(resultNum: string, targetNum: string): boolean {
  const r = normalizeBillNum(resultNum);
  const t = normalizeBillNum(targetNum);
  if (r === t) return true;
  // SB482 should match S482, and vice versa
  const variants = [
    t,
    t.replace(/^SB/, "S"), t.replace(/^S(?!B)/, "SB"),
    t.replace(/^HB/, "H"), t.replace(/^H(?!B)/, "HB"),
  ];
  return variants.includes(r);
}

// Search LegiScan for a specific bill by state and bill number
export async function legiscanFindBill(
  apiKey: string,
  state: string,
  billNumber: string
): Promise<LegiscanSearchResult | null> {
  // Extract the numeric portion for alternative searches
  const numMatch = billNumber.match(/(\d+)/);
  const num = numMatch ? numMatch[1] : billNumber;

  // Try multiple search queries to maximize our chance of finding the bill
  const queries = [billNumber];
  // Also try with just the number, and with SB/S/HB/H prefixes
  if (num !== billNumber) queries.push(num);
  const prefixes = ["SB", "S", "HB", "H"];
  for (const p of prefixes) {
    const variant = `${p} ${num}`;
    if (normalizeBillNum(variant) !== normalizeBillNum(billNumber)) {
      queries.push(variant);
    }
  }

  for (const query of queries) {
    const results = await legiscanSearch(apiKey, query, state);

    // Try to find a match on bill number (including SB/S variants)
    const exact = results.find((r) => billNumberMatches(r.bill_number, billNumber));
    if (exact) return exact;

    // Also check with prefix variants
    for (const prefix of prefixes) {
      const match = results.find((r) =>
        billNumberMatches(r.bill_number, `${prefix}${num}`)
      );
      if (match) return match;
    }
  }

  // Don't blindly return the first result — it's probably wrong
  return null;
}
