"use client";

import { useState } from "react";
import { useApiKeys } from "@/lib/api-keys";
import { useBills, Bill } from "@/lib/bills";
import {
  legiscanSearch,
  legiscanFindBill,
  legiscanGetBill,
  analyzeBill,
  US_STATES,
  statusLabel,
  LegiscanSearchResult,
} from "@/lib/legiscan";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Search,
  Loader2,
  Plus,
  Brain,
  AlertTriangle,
  ExternalLink,
  BookmarkPlus,
} from "lucide-react";
import { toast } from "sonner";

export function BillSearch() {
  const { keys, hasLegiscan, hasOpenai } = useApiKeys();
  const { addBill, bills } = useBills();
  const [query, setQuery] = useState("artificial intelligence");
  const [state, setState] = useState("ALL");
  const [results, setResults] = useState<LegiscanSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  
  // Manual search fields
  const [manualState, setManualState] = useState("");
  const [manualBillType, setManualBillType] = useState("");
  const [manualBillNumber, setManualBillNumber] = useState("");
  const [manualLoading, setManualLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState<Record<number, boolean>>({});
  const [analyses, setAnalyses] = useState<
    Record<number, { relevanceScore: number; concerns: string[]; summary: string; flaggedProvisions: string[] }>
  >({});

  const handleSearch = async () => {
    if (!hasLegiscan) {
      toast.error("Please add your LegiScan API key in Settings first.");
      return;
    }
    setLoading(true);
    try {
      const data = await legiscanSearch(keys.legiscan, query, state);
      setResults(data);
      if (data.length === 0) {
        toast.info("No bills found matching your search.");
      } else {
        toast.success(`Found ${data.length} bill(s).`);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Search failed");
    } finally {
      setLoading(false);
    }
  };

  const handleManualSearch = async () => {
    if (!hasLegiscan) {
      toast.error("Please add your LegiScan API key in Settings first.");
      return;
    }
    if (!manualState || !manualBillType || !manualBillNumber) {
      toast.error("Please fill in all fields: State, Bill Type, and Bill Number.");
      return;
    }

    setManualLoading(true);
    try {
      const billNumber = `${manualBillType.toUpperCase()}${manualBillNumber.trim()}`;
      toast.info(`Searching for ${billNumber} in ${US_STATES[manualState] || manualState}...`);
      const result = await legiscanFindBill(keys.legiscan, manualState, billNumber);
      
      if (!result) {
        toast.error(`Could not find bill "${billNumber}" in ${US_STATES[manualState] || manualState} on LegiScan.`);
        setResults([]);
      } else {
        setResults([result]);
        toast.success(`Found ${result.bill_number}`);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Search failed");
    } finally {
      setManualLoading(false);
    }
  };

  const handleAnalyze = async (result: LegiscanSearchResult) => {
    if (!hasOpenai) {
      toast.error("Please add your OpenAI API key in Settings first.");
      return;
    }
    if (!hasLegiscan) {
      toast.error("Please add your LegiScan API key in Settings first.");
      return;
    }

    setAnalyzing((prev) => ({ ...prev, [result.bill_id]: true }));
    try {
      // Get full bill details
      const bill = await legiscanGetBill(keys.legiscan, result.bill_id);
      const analysis = await analyzeBill(
        keys.openai,
        result.title,
        bill.description || result.title,
        undefined // Could fetch bill text too but it costs more API calls
      );
      setAnalyses((prev) => ({ ...prev, [result.bill_id]: analysis }));
      toast.success(`Analysis complete: Relevance ${analysis.relevanceScore}/100`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setAnalyzing((prev) => ({ ...prev, [result.bill_id]: false }));
    }
  };

  const handleTrack = async (result: LegiscanSearchResult) => {
    const existing = bills.find(
      (b) => b.legiscanBillId === result.bill_id
    );
    if (existing) {
      toast.info("This bill is already being tracked.");
      return;
    }

    const analysis = analyses[result.bill_id];

    let fullBill = null;
    if (hasLegiscan) {
      try {
        fullBill = await legiscanGetBill(keys.legiscan, result.bill_id);
      } catch {}
    }

    const bill: Bill = {
      id: `legiscan-${result.bill_id}`,
      legiscanBillId: result.bill_id,
      state: result.state,
      billNumber: result.bill_number,
      title: result.title,
      description: fullBill?.description,
      status: fullBill ? statusLabel(fullBill.status) : "Unknown",
      statusDate: result.last_action_date,
      url: result.url,
      lastAction: result.last_action,
      lastActionDate: result.last_action_date,
      sponsors: fullBill?.sponsors?.map((s) => s.name),
      subjects: fullBill?.subjects?.map((s) => s.subject_name),
      relevanceScore: analysis?.relevanceScore,
      relevanceSummary: analysis?.summary,
      firstAmendmentConcerns: analysis?.concerns,
      tracked: true,
      discoveredAt: new Date().toISOString(),
      lastChecked: new Date().toISOString(),
    };

    addBill(bill);
    toast.success(`Now tracking ${result.bill_number}`);
  };

  const handleAnalyzeAll = async () => {
    if (!hasOpenai || !hasLegiscan) {
      toast.error("Both API keys are required for batch analysis.");
      return;
    }

    const unanalyzed = results.filter((r) => !analyses[r.bill_id]);
    if (unanalyzed.length === 0) {
      toast.info("All results have been analyzed.");
      return;
    }

    toast.info(`Analyzing ${unanalyzed.length} bills...`);

    for (const result of unanalyzed) {
      await handleAnalyze(result);
      // Small delay to avoid rate limiting
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    toast.success("Batch analysis complete!");
  };

  const scoreColor = (score: number) => {
    if (score >= 80) return "bg-red-100 text-red-800 border-red-200";
    if (score >= 60) return "bg-orange-100 text-orange-800 border-orange-200";
    if (score >= 40) return "bg-yellow-100 text-yellow-800 border-yellow-200";
    return "bg-gray-100 text-gray-800 border-gray-200";
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Discover Bills</h2>
        <p className="text-muted-foreground">
          Search for AI regulation bills and analyze them for First Amendment concerns.
        </p>
      </div>

      {/* Search Controls */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Search className="h-5 w-5" />
              <CardTitle className="text-base">Keyword Search</CardTitle>
            </div>
            <CardDescription>
              Search for bills by keywords across all states or a specific state.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-3">
              <Input
                placeholder='e.g. "artificial intelligence", "AI regulation"'
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              />
              <div className="flex gap-2">
                <Select value={state} onValueChange={setState}>
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="All States" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All States</SelectItem>
                    {Object.entries(US_STATES).map(([code, name]) => (
                      <SelectItem key={code} value={code}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button onClick={handleSearch} disabled={loading}>
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <Search className="h-4 w-4 mr-2" />
                  )}
                  Search
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <BookmarkPlus className="h-5 w-5" />
              <CardTitle className="text-base">Search by Bill Number</CardTitle>
            </div>
            <CardDescription>
              Find a specific bill by state, type, and number (e.g., VA SB 141).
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
                onKeyDown={(e) => e.key === "Enter" && handleManualSearch()}
                className="w-[100px]"
              />
              <Button 
                onClick={handleManualSearch} 
                disabled={manualLoading || !manualState || !manualBillType || !manualBillNumber}
              >
                {manualLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Search className="h-4 w-4 mr-2" />
                )}
                Search
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Results */}
      {results.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              {results.length} results found
            </p>
            <Button variant="outline" size="sm" onClick={handleAnalyzeAll} disabled={!hasOpenai}>
              <Brain className="h-4 w-4 mr-2" />
              Analyze All for 1A Concerns
            </Button>
          </div>

          <div className="grid gap-3">
            {results.map((result) => {
              const analysis = analyses[result.bill_id];
              const isAnalyzing = analyzing[result.bill_id];
              const isTracked = bills.some((b) => b.legiscanBillId === result.bill_id);

              return (
                <Card key={result.bill_id} className="overflow-hidden">
                  <CardContent className="pt-4 pb-4">
                    <div className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <Badge variant="outline">{result.state}</Badge>
                            <Badge variant="secondary">{result.bill_number}</Badge>
                            {analysis && (
                              <Badge className={scoreColor(analysis.relevanceScore)}>
                                Relevance: {analysis.relevanceScore}/100
                              </Badge>
                            )}
                          </div>
                          <h3 className="font-semibold text-sm leading-tight line-clamp-2">
                            {result.title}
                          </h3>
                          <p className="text-xs text-muted-foreground mt-1">
                            Last action: {result.last_action} ({result.last_action_date})
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleAnalyze(result)}
                            disabled={isAnalyzing}
                            title="Analyze for 1A concerns"
                          >
                            {isAnalyzing ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Brain className="h-4 w-4" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleTrack(result)}
                            disabled={isTracked}
                            title={isTracked ? "Already tracked" : "Track this bill"}
                          >
                            <BookmarkPlus className={`h-4 w-4 ${isTracked ? "text-primary" : ""}`} />
                          </Button>
                          {result.url && (
                            <a
                              href={result.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-accent"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Analysis Results */}
                      {analysis && (
                        <div className="bg-muted/50 rounded-lg p-3 text-sm space-y-2">
                          <p>{analysis.summary}</p>
                          {analysis.concerns.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {analysis.concerns.map((c) => (
                                <Badge key={c} variant="outline" className="text-xs">
                                  <AlertTriangle className="h-3 w-3 mr-1" />
                                  {c}
                                </Badge>
                              ))}
                            </div>
                          )}
                          {analysis.flaggedProvisions.length > 0 && (
                            <div className="text-xs text-muted-foreground">
                              <strong>Flagged provisions:</strong>
                              <ul className="list-disc list-inside mt-1">
                                {analysis.flaggedProvisions.map((p, i) => (
                                  <li key={i}>{p}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
