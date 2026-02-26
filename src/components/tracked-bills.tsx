"use client";

import { useState } from "react";
import { useApiKeys } from "@/lib/api-keys";
import { useBills, Bill } from "@/lib/bills";
import { parseBillInput, legiscanFindBill, legiscanGetBill, analyzeBill, statusLabel, US_STATES } from "@/lib/legiscan";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  RefreshCw,
  Trash2,
  ExternalLink,
  Brain,
  AlertTriangle,
  ArrowUpDown,
  Link2,
  Plus,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

type SortField = "relevance" | "date" | "state";

export function TrackedBills() {
  const { keys, hasLegiscan, hasOpenai } = useApiKeys();
  const { trackedBills, addBill, removeBill, updateBill, bills } = useBills();
  const [refreshing, setRefreshing] = useState<Record<string, boolean>>({});
  const [analyzing, setAnalyzing] = useState<Record<string, boolean>>({});
  type BillChange = { oldStatus: string; newStatus: string; statusChanged: boolean; oldAction: string; newAction: string; actionChanged: boolean };
  const [recentChanges, setRecentChanges] = useState<Record<string, BillChange>>({});
  const [sortBy, setSortBy] = useState<SortField>("date");
  const [urlInput, setUrlInput] = useState("");
  const [addingByUrl, setAddingByUrl] = useState(false);
  
  // Manual search fields
  const [manualState, setManualState] = useState("");
  const [manualBillType, setManualBillType] = useState("");
  const [manualBillNumber, setManualBillNumber] = useState("");
  const [addingManual, setAddingManual] = useState(false);
  
  // Batch upload - spreadsheet style
  type BatchRow = { state: string; type: string; number: string };
  const [batchRows, setBatchRows] = useState<BatchRow[]>([{ state: "", type: "", number: "" }]);
  const [batchProcessing, setBatchProcessing] = useState(false);

  const trackBill = async (state: string, billNumber: string, originalInput: string, silent = false) => {
    if (!hasLegiscan) {
      if (!silent) toast.error("LegiScan API key required. Go to Settings to add it.");
      return { success: false, error: "No API key" };
    }

    try {
      if (!silent) toast.info(`Searching for ${billNumber} in ${US_STATES[state] || state}...`);
      const result = await legiscanFindBill(keys.legiscan, state, billNumber);

      if (!result) {
        if (!silent) toast.error(`Could not find bill "${billNumber}" in ${US_STATES[state] || state} on LegiScan.`);
        return { success: false, error: "Bill not found" };
      }

      // Check if already tracked
      if (bills.some((b) => b.legiscanBillId === result.bill_id)) {
        if (!silent) toast.info("This bill is already being tracked.");
        return { success: false, error: "Already tracked" };
      }

      // Get full bill details
      const fullBill = await legiscanGetBill(keys.legiscan, result.bill_id);

      const bill: Bill = {
        id: `legiscan-${result.bill_id}`,
        legiscanBillId: result.bill_id,
        state: result.state,
        billNumber: result.bill_number,
        title: fullBill.title || result.title,
        description: fullBill.description,
        status: statusLabel(fullBill.status),
        statusDate: result.last_action_date,
        url: result.url || originalInput,
        lastAction: fullBill.last_action || result.last_action,
        lastActionDate: fullBill.last_action_date || result.last_action_date,
        sponsors: fullBill.sponsors?.map((s) => s.name),
        subjects: fullBill.subjects?.map((s) => s.subject_name),
        tracked: true,
        discoveredAt: new Date().toISOString(),
        lastChecked: new Date().toISOString(),
      };

      addBill(bill);
      if (!silent) toast.success(`Now tracking ${result.bill_number} (${US_STATES[result.state] || result.state})`);
      return { success: true, billNumber: result.bill_number, state: result.state };
    } catch (err: unknown) {
      if (!silent) toast.error(err instanceof Error ? err.message : "Failed to add bill");
      return { success: false, error: err instanceof Error ? err.message : "Failed to add bill" };
    }
  };

  const handleAddByUrl = async () => {
    const input = urlInput.trim();
    if (!input) return;

    const parsed = parseBillInput(input);
    if (!parsed) {
      toast.error(
        "Could not parse that input. Try a URL (e.g. flsenate.gov, legiscan.com) or a bill reference like 'FL S0482'."
      );
      return;
    }

    setAddingByUrl(true);
    try {
      await trackBill(parsed.state, parsed.billNumber, input);
      setUrlInput("");
    } finally {
      setAddingByUrl(false);
    }
  };

  const handleAddManual = async () => {
    if (!manualState || !manualBillType || !manualBillNumber) {
      toast.error("Please fill in all fields: State, Bill Type, and Bill Number.");
      return;
    }

    const billNumber = `${manualBillType.toUpperCase()}${manualBillNumber.trim()}`;
    const reference = `${manualState} ${billNumber}`;

    setAddingManual(true);
    try {
      await trackBill(manualState, billNumber, reference);
      setManualState("");
      setManualBillType("");
      setManualBillNumber("");
    } finally {
      setAddingManual(false);
    }
  };

  const handleBatchPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pastedText = e.clipboardData.getData("text");
    const lines = pastedText.split("\n").map(l => l.trim()).filter(Boolean);
    
    const newRows: BatchRow[] = [];
    for (const line of lines) {
      // Try tab-separated (Excel default) or comma-separated
      const parts = line.includes("\t") ? line.split("\t") : line.split(/[,\s]+/);
      if (parts.length >= 3) {
        newRows.push({
          state: parts[0].trim().toUpperCase(),
          type: parts[1].trim().toUpperCase(),
          number: parts[2].trim(),
        });
      } else if (parts.length === 2) {
        // Handle "STATE TYPE+NUMBER" format like "VA SB141"
        const match = parts[1].match(/^([A-Z]+)(\d+)$/i);
        if (match) {
          newRows.push({
            state: parts[0].trim().toUpperCase(),
            type: match[1].toUpperCase(),
            number: match[2],
          });
        }
      }
    }
    
    if (newRows.length > 0) {
      setBatchRows(newRows);
    }
  };

  const handleBatchUpload = async () => {
    if (!hasLegiscan) {
      toast.error("LegiScan API key required. Go to Settings to add it.");
      return;
    }

    const validRows = batchRows.filter(r => r.state && r.type && r.number);
    if (validRows.length === 0) {
      toast.error("Please fill in at least one complete row (State, Type, Number).");
      return;
    }

    setBatchProcessing(true);
    const results = { success: 0, failed: 0, skipped: 0 };

    toast.info(`Processing ${validRows.length} bills...`);

    for (const row of validRows) {
      const billNumber = `${row.type}${row.number}`;
      const reference = `${row.state} ${billNumber}`;
      const result = await trackBill(row.state, billNumber, reference, true);
      
      if (result?.success) {
        results.success++;
      } else if (result?.error === "Already tracked") {
        results.skipped++;
      } else {
        results.failed++;
      }
      // Small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 300));
    }

    setBatchProcessing(false);
    setBatchRows([{ state: "", type: "", number: "" }]);

    toast.success(
      `Batch complete: ${results.success} added, ${results.skipped} already tracked, ${results.failed} failed`
    );
  };

  const updateBatchRow = (index: number, field: keyof BatchRow, value: string) => {
    const updated = [...batchRows];
    updated[index][field] = value;
    setBatchRows(updated);
  };

  const handleRefresh = async (billId: string, legiscanBillId?: number): Promise<boolean> => {
    if (!hasLegiscan || !legiscanBillId) {
      toast.error("LegiScan API key required to refresh bill status.");
      return false;
    }

    setRefreshing((prev) => ({ ...prev, [billId]: true }));
    try {
      const existing = trackedBills.find((b) => b.id === billId);
      const bill = await legiscanGetBill(keys.legiscan, legiscanBillId);
      const newStatus = statusLabel(bill.status);

      // Detect changes — ignore N/A or empty values
      const statusChanged = !!(existing && existing.status !== newStatus && newStatus !== "N/A");
      const newAction = bill.last_action || "";
      const oldAction = existing?.lastAction || "";
      const actionChanged = !!(existing && oldAction !== newAction && newAction !== "" && newAction !== "N/A");
      const changed = statusChanged || actionChanged;

      if (changed && existing) {
        setRecentChanges((prev) => ({
          ...prev,
          [billId]: {
            oldStatus: existing.status || "Unknown",
            newStatus,
            statusChanged,
            oldAction: existing.lastAction || "N/A",
            newAction: bill.last_action || "N/A",
            actionChanged,
          },
        }));
        setTimeout(() => setRecentChanges((prev) => {
          const next = { ...prev };
          delete next[billId];
          return next;
        }), 60000);
      }

      updateBill(billId, {
        status: newStatus,
        lastAction: bill.last_action,
        lastActionDate: bill.last_action_date,
        title: bill.title,
        description: bill.description,
        sponsors: bill.sponsors?.map((s) => s.name),
        subjects: bill.subjects?.map((s) => s.subject_name),
        lastChecked: new Date().toISOString(),
      });

      if (changed) {
        toast.warning(
          `UPDATE: ${bill.bill_number} has changed!${statusChanged ? ` Status: ${existing!.status} → ${newStatus}.` : ""}${actionChanged ? ` New action: ${bill.last_action}` : ""}`,
          { duration: 10000 }
        );
      } else {
        toast.success(`${bill.bill_number} — no changes`);
      }
      return changed;
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Refresh failed");
      return false;
    } finally {
      setRefreshing((prev) => ({ ...prev, [billId]: false }));
    }
  };

  const handleAnalyze = async (billId: string) => {
    if (!hasOpenai) {
      toast.error("OpenAI API key required for analysis.");
      return;
    }

    const bill = trackedBills.find((b) => b.id === billId);
    if (!bill) return;

    setAnalyzing((prev) => ({ ...prev, [billId]: true }));
    try {
      const analysis = await analyzeBill(
        keys.openai,
        bill.title,
        bill.description,
        undefined
      );
      updateBill(billId, {
        relevanceScore: analysis.relevanceScore,
        relevanceSummary: analysis.summary,
        firstAmendmentConcerns: analysis.concerns,
      });
      toast.success(`Analysis complete: Relevance ${analysis.relevanceScore}/100`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setAnalyzing((prev) => ({ ...prev, [billId]: false }));
    }
  };

  const handleRefreshAll = async () => {
    if (!hasLegiscan) {
      toast.error("LegiScan API key required.");
      return;
    }

    toast.info(`Refreshing ${trackedBills.length} bills...`);
    let changedCount = 0;
    for (const bill of trackedBills) {
      if (bill.legiscanBillId) {
        const changed = await handleRefresh(bill.id, bill.legiscanBillId);
        if (changed) changedCount++;
        await new Promise((r) => setTimeout(r, 300));
      }
    }
    if (changedCount > 0) {
      toast.warning(`Refresh complete: ${changedCount} bill(s) have updates!`, { duration: 10000 });
    } else {
      toast.success("All bills refreshed — no changes detected.");
    }
  };

  const sortedBills = [...trackedBills].sort((a, b) => {
    if (sortBy === "relevance") {
      return (b.relevanceScore ?? -1) - (a.relevanceScore ?? -1);
    }
    if (sortBy === "state") {
      return a.state.localeCompare(b.state);
    }
    // date
    return (
      new Date(b.lastActionDate || b.discoveredAt).getTime() -
      new Date(a.lastActionDate || a.discoveredAt).getTime()
    );
  });

  const scoreColor = (score: number) => {
    if (score >= 80) return "bg-red-100 text-red-800 border-red-200";
    if (score >= 60) return "bg-orange-100 text-orange-800 border-orange-200";
    if (score >= 40) return "bg-yellow-100 text-yellow-800 border-yellow-200";
    return "bg-gray-100 text-gray-800 border-gray-200";
  };

  const statusColor = (status: string) => {
    const s = status.toLowerCase();
    if (s.includes("passed") || s.includes("enrolled")) return "bg-green-100 text-green-800";
    if (s.includes("failed") || s.includes("vetoed")) return "bg-red-100 text-red-800";
    if (s.includes("introduced")) return "bg-blue-100 text-blue-800";
    return "bg-gray-100 text-gray-800";
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Tracked Bills</h2>
          <p className="text-muted-foreground">
            {trackedBills.length} bill{trackedBills.length !== 1 ? "s" : ""} being monitored
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const fields: SortField[] = ["date", "relevance", "state"];
              const idx = fields.indexOf(sortBy);
              setSortBy(fields[(idx + 1) % fields.length]);
            }}
          >
            <ArrowUpDown className="h-4 w-4 mr-1" />
            Sort: {sortBy}
          </Button>
          <Button variant="outline" size="sm" onClick={handleRefreshAll} disabled={!hasLegiscan}>
            <RefreshCw className="h-4 w-4 mr-1" />
            Refresh All
          </Button>
        </div>
      </div>

      {/* Track by URL or Manual Entry */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Link2 className="h-5 w-5" />
              <CardTitle className="text-base">Track by URL</CardTitle>
            </div>
            <CardDescription>
              Paste a link from any state legislature site or congress.gov.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <Input
                placeholder="e.g. https://www.flsenate.gov/Session/Bill/2026/482"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddByUrl()}
                className="flex-1"
              />
              <Button onClick={handleAddByUrl} disabled={addingByUrl || !urlInput.trim()}>
                {addingByUrl ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Plus className="h-4 w-4 mr-2" />
                )}
                Track
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Plus className="h-5 w-5" />
              <CardTitle className="text-base">Track by Bill Number</CardTitle>
            </div>
            <CardDescription>
              Enter state, bill type, and number (e.g., VA SB 141).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <Select value={manualState} onValueChange={setManualState}>
                <SelectTrigger className="w-[100px]">
                  <SelectValue placeholder="State" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(US_STATES).map(([code, name]) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                placeholder="Type (SB, HB, etc.)"
                value={manualBillType}
                onChange={(e) => setManualBillType(e.target.value)}
                className="w-[120px]"
              />
              <Input
                placeholder="Number"
                value={manualBillNumber}
                onChange={(e) => setManualBillNumber(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddManual()}
                className="w-[100px]"
              />
              <Button 
                onClick={handleAddManual} 
                disabled={addingManual || !manualState || !manualBillType || !manualBillNumber}
              >
                {addingManual ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Plus className="h-4 w-4 mr-2" />
                )}
                Track
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Batch Upload */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            <CardTitle className="text-base">Batch Upload</CardTitle>
          </div>
          <CardDescription>
            Click into a cell and paste from Excel. 3 columns: State, Type, Number.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div
              className="border rounded-md overflow-hidden font-mono text-sm"
              onPaste={handleBatchPaste}
            >
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-muted/50">
                    <th className="border-b border-r px-3 py-2 text-left font-semibold w-24">State</th>
                    <th className="border-b border-r px-3 py-2 text-left font-semibold w-28">Type</th>
                    <th className="border-b px-3 py-2 text-left font-semibold w-28">Number</th>
                  </tr>
                </thead>
                <tbody>
                  {batchRows.map((row, i) => (
                    <tr key={i} className="border-b last:border-b-0 hover:bg-muted/20">
                      <td className="border-r px-3 py-1.5">
                        <input
                          className="w-full bg-transparent outline-none uppercase"
                          value={row.state}
                          onChange={(e) => updateBatchRow(i, "state", e.target.value.toUpperCase())}
                          placeholder="VA"
                        />
                      </td>
                      <td className="border-r px-3 py-1.5">
                        <input
                          className="w-full bg-transparent outline-none uppercase"
                          value={row.type}
                          onChange={(e) => updateBatchRow(i, "type", e.target.value.toUpperCase())}
                          placeholder="SB"
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          className="w-full bg-transparent outline-none"
                          value={row.number}
                          onChange={(e) => updateBatchRow(i, "number", e.target.value)}
                          placeholder="141"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-between items-center">
              <p className="text-xs text-muted-foreground">
                {batchRows.filter(r => r.state && r.type && r.number).length} of {batchRows.length} rows ready
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setBatchRows([{ state: "", type: "", number: "" }])}>
                  Clear
                </Button>
                <Button 
                  onClick={handleBatchUpload} 
                  disabled={batchProcessing || batchRows.filter(r => r.state && r.type && r.number).length === 0}
                >
                  {batchProcessing ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <Upload className="h-4 w-4 mr-2" />
                  )}
                  {batchProcessing ? "Processing..." : "Upload All"}
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {trackedBills.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">
              No bills tracked yet. Paste a URL above or use the <strong>Discover</strong> tab to find bills.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {sortedBills.map((bill) => {
            const isRefreshing = refreshing[bill.id];
            const isAnalyzing = analyzing[bill.id];

            return (
              <Card key={bill.id} className={`overflow-hidden transition-colors ${recentChanges[bill.id] ? "border-amber-300 bg-amber-50/50" : ""}`}>
                <CardContent className="pt-4 pb-4">
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <Badge variant="outline">{bill.state}</Badge>
                          <Badge variant="secondary">{bill.billNumber}</Badge>
                          <Badge className={statusColor(bill.status)}>{bill.status}</Badge>
                          {bill.relevanceScore !== undefined && (
                            <Badge className={scoreColor(bill.relevanceScore)}>
                              Relevance: {bill.relevanceScore}/100
                            </Badge>
                          )}
                        </div>
                        <h3 className="font-semibold text-sm leading-tight">
                          {bill.title}
                        </h3>
                        {bill.description && bill.description !== bill.title && (
                          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                            {bill.description}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground mt-1">
                          Last action: {bill.lastAction || "N/A"} ({bill.lastActionDate || "N/A"})
                        </p>
                        {bill.sponsors && bill.sponsors.length > 0 && (
                          <p className="text-xs text-muted-foreground">
                            Sponsors: {bill.sponsors.join(", ")}
                          </p>
                        )}
                        {bill.lastChecked && (
                          <p className="text-xs text-muted-foreground/60">
                            Last checked: {new Date(bill.lastChecked).toLocaleString()}
                          </p>
                        )}
                        {recentChanges[bill.id] && (
                          <div className="mt-2 p-2 rounded-md bg-amber-100/80 border border-amber-200 text-xs space-y-1">
                            <p className="font-semibold text-amber-900 text-xs">Updated just now</p>
                            {recentChanges[bill.id].statusChanged && (
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-amber-800">Status:</span>
                                <span className="line-through text-amber-700/60">{recentChanges[bill.id].oldStatus}</span>
                                <span className="text-amber-800">→</span>
                                <span className="font-semibold text-amber-900">{recentChanges[bill.id].newStatus}</span>
                              </div>
                            )}
                            {recentChanges[bill.id].actionChanged && (
                              <div className="flex items-start gap-2">
                                <span className="font-medium text-amber-800 shrink-0">Action:</span>
                                <div className="min-w-0">
                                  <div className="line-through text-amber-700/60">{recentChanges[bill.id].oldAction}</div>
                                  <div className="font-semibold text-amber-900">{recentChanges[bill.id].newAction}</div>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRefresh(bill.id, bill.legiscanBillId)}
                          disabled={isRefreshing}
                          title="Refresh status"
                        >
                          {isRefreshing ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <RefreshCw className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleAnalyze(bill.id)}
                          disabled={isAnalyzing}
                          title="Analyze for 1A concerns"
                        >
                          {isAnalyzing ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Brain className="h-4 w-4" />
                          )}
                        </Button>
                        {bill.url && (
                          <a
                            href={bill.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-accent"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            removeBill(bill.id);
                            toast.success(`Removed ${bill.billNumber}`);
                          }}
                          title="Remove from tracking"
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {/* Analysis */}
                    {bill.relevanceSummary && (
                      <div className="bg-muted/50 rounded-lg p-3 text-sm space-y-2">
                        <p>{bill.relevanceSummary}</p>
                        {bill.firstAmendmentConcerns && bill.firstAmendmentConcerns.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {bill.firstAmendmentConcerns.map((c) => (
                              <Badge key={c} variant="outline" className="text-xs">
                                <AlertTriangle className="h-3 w-3 mr-1" />
                                {c}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Subjects */}
                    {bill.subjects && bill.subjects.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {bill.subjects.map((s) => (
                          <Badge key={s} variant="outline" className="text-xs font-normal">
                            {s}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
