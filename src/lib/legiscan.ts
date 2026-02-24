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

// Map of state legislature hostnames to state abbreviations
const STATE_HOSTS: Record<string, string> = {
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

function stateFromHost(host: string): string | null {
  for (const [domain, st] of Object.entries(STATE_HOSTS)) {
    if (host.includes(domain)) return st;
  }
  return null;
}

/**
 * Parse any user input (URL or plain text) into { state, billNumber }.
 *
 * Supported inputs:
 *   - LegiScan URL:  https://legiscan.com/FL/bill/S0482/2026
 *   - State URL:     https://www.flsenate.gov/Session/Bill/2026/482
 *   - Congress URL:  https://www.congress.gov/bill/118th-congress/house-bill/1234
 *   - Plain text:    FL S0482, FL SB 482, CA AB 1234, TX HB1234
 */
export function parseBillInput(input: string): { state: string; billNumber: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // ── Try as URL first ──
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    const parts = u.pathname.split("/").filter(Boolean);

    // LegiScan: /FL/bill/S0482/2026
    if (host.includes("legiscan.com")) {
      const billIdx = parts.indexOf("bill");
      if (billIdx >= 0 && parts[billIdx - 1] && parts[billIdx + 1]) {
        return { state: parts[billIdx - 1].toUpperCase(), billNumber: parts[billIdx + 1] };
      }
    }

    // Congress.gov: /bill/118th-congress/house-bill/1234
    if (host.includes("congress.gov")) {
      const billIdx = parts.indexOf("bill");
      if (billIdx >= 0 && parts[billIdx + 2]) {
        const type = parts[billIdx + 2].replace(/-/g, " ").toUpperCase();
        const num = parts[billIdx + 3] || "";
        return { state: "US", billNumber: `${type} ${num}`.trim() };
      }
    }

    // Any state legislature URL — figure out the state from the hostname,
    // then extract a bill-number-like token from the URL path/query
    const state = stateFromHost(host);
    if (state) {
      const fullText = (u.pathname + " " + u.search).toUpperCase();

      // Look for explicit bill number pattern in URL (e.g. HB1234, SB 482, S0482)
      const billMatch = fullText.match(/\b(SB|HB|AB|SJR|HJR|SR|HR|SCR|HCR|S|H)\s*(\d+)\b/);
      if (billMatch) {
        return { state, billNumber: `${billMatch[1]}${billMatch[2].padStart(4, "0")}` };
      }

      // Florida special case: /Session/Bill/2026/482 — just a bare number at the end
      if (host.includes("flsenate.gov") || host.includes("myfloridahouse.gov")) {
        const lastNum = parts.filter((p) => /^\d+$/.test(p)).pop();
        if (lastNum) {
          const prefix = host.includes("flsenate.gov") ? "S" : "H";
          return { state: "FL", billNumber: `${prefix}${lastNum.padStart(4, "0")}` };
        }
      }

      // Generic: grab the last path segment that looks like a number
      const lastNum = parts.filter((p) => /^\d+$/.test(p)).pop();
      if (lastNum) {
        return { state, billNumber: lastNum };
      }
    }
  } catch {
    // Not a URL — fall through to plain text parsing
  }

  // ── Plain text: "FL S0482", "FL SB 482", "CA AB1234" ──
  const textMatch = trimmed.toUpperCase().match(
    /^([A-Z]{2})\s+(SB|HB|AB|SJR|HJR|SR|HR|SCR|HCR|S|H)\s*(\d+)$/
  );
  if (textMatch) {
    return { state: textMatch[1], billNumber: `${textMatch[2]}${textMatch[3]}` };
  }

  return null;
}

/**
 * Find a bill on LegiScan by state and bill number.
 * Simply searches with the bill number as query + state filter,
 * then returns the first result. LegiScan's search is precise when
 * given a state filter and a bill number like "S0482".
 */
export async function legiscanFindBill(
  apiKey: string,
  state: string,
  billNumber: string
): Promise<LegiscanSearchResult | null> {
  const results = await legiscanSearch(apiKey, billNumber, state);
  return results.length > 0 ? results[0] : null;
}
