"use client";

import { useState } from "react";
import { useBills } from "@/lib/bills";
import { useApiKeys } from "@/lib/api-keys";
import { legiscanGetBill, statusLabel } from "@/lib/legiscan";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  FileText,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  TrendingUp,
  MapPin,
  RefreshCw,
  Loader2,
} from "lucide-react";

interface BillChange {
  oldStatus: string;
  newStatus: string;
  statusChanged: boolean;
  oldAction: string;
  newAction: string;
  actionChanged: boolean;
}

export function Dashboard() {
  const { trackedBills, updateBill } = useBills();
  const { keys, hasLegiscan, hasOpenai } = useApiKeys();
  const [refreshing, setRefreshing] = useState(false);
  const [recentChanges, setRecentChanges] = useState<Record<string, BillChange>>({});

  const handleRefreshAll = async () => {
    if (!hasLegiscan) {
      toast.error("LegiScan API key required. Go to Settings to add it.");
      return;
    }

    const billsToRefresh = trackedBills.filter((b) => b.legiscanBillId);
    if (billsToRefresh.length === 0) {
      toast.info("No tracked bills to refresh.");
      return;
    }

    setRefreshing(true);
    setRecentChanges({});
    const changesList: string[] = [];
    const newChanges: Record<string, BillChange> = {};
    let errors = 0;

    for (const bill of billsToRefresh) {
      try {
        const fresh = await legiscanGetBill(keys.legiscan, bill.legiscanBillId!);
        const newStatus = statusLabel(fresh.status);
        const statusChanged = bill.status !== newStatus && newStatus !== "N/A";
        const newAction = fresh.last_action || "";
        const oldAction = bill.lastAction || "";
        const actionChanged = oldAction !== newAction && newAction !== "" && newAction !== "N/A";

        if (statusChanged || actionChanged) {
          changesList.push(
            `${bill.billNumber}: ${statusChanged ? `${bill.status} → ${newStatus}` : fresh.last_action}`
          );
          newChanges[bill.id] = {
            oldStatus: bill.status || "Unknown",
            newStatus,
            statusChanged,
            oldAction: bill.lastAction || "N/A",
            newAction: fresh.last_action || "N/A",
            actionChanged,
          };
        }

        updateBill(bill.id, {
          status: newStatus,
          lastAction: fresh.last_action,
          lastActionDate: fresh.last_action_date,
          title: fresh.title,
          description: fresh.description,
          sponsors: fresh.sponsors?.map((s) => s.name),
          subjects: fresh.subjects?.map((s) => s.subject_name),
          lastChecked: new Date().toISOString(),
        });
      } catch {
        errors++;
      }
      // Rate limit
      await new Promise((r) => setTimeout(r, 250));
    }

    setRefreshing(false);
    setRecentChanges(newChanges);

    // Auto-dismiss change banners after 60 seconds
    if (Object.keys(newChanges).length > 0) {
      setTimeout(() => setRecentChanges({}), 60000);
    }

    if (changesList.length > 0) {
      toast.warning(`${changesList.length} bill(s) updated:\n${changesList.join("\n")}`, { duration: 15000 });
    } else if (errors > 0) {
      toast.error(`Refresh done. ${errors} bill(s) failed.`);
    } else {
      toast.success(`All ${billsToRefresh.length} bills up to date — no changes.`);
    }
  };

  const highRelevance = trackedBills.filter(
    (b) => b.relevanceScore !== undefined && b.relevanceScore >= 70
  );
  const analyzedBills = trackedBills.filter(
    (b) => b.relevanceScore !== undefined
  );
  const statesTracked = new Set(trackedBills.map((b) => b.state)).size;

  // Recent activity — bills with actions in last 14 days
  const twoWeeksAgo = new Date();
  twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
  const recentActivity = trackedBills.filter((b) => {
    if (!b.lastActionDate) return false;
    return new Date(b.lastActionDate) >= twoWeeksAgo;
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Dashboard</h2>
        <p className="text-muted-foreground">
          FIREWatch — Overview
        </p>
      </div>

      {/* API Key Status */}
      {(!hasLegiscan || !hasOpenai) && (
        <Card className="border-yellow-200 bg-yellow-50">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-yellow-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-yellow-800">API keys needed</p>
                <p className="text-sm text-yellow-700 mt-1">
                  {!hasLegiscan && "LegiScan API key is required to search and track bills. "}
                  {!hasOpenai && "OpenAI API key is required for AI relevance analysis. "}
                  Go to <strong>Settings</strong> to add your keys.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Tracked Bills</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{trackedBills.length}</div>
            <p className="text-xs text-muted-foreground">
              across {statesTracked} state{statesTracked !== 1 ? "s" : ""}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">High Relevance</CardTitle>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{highRelevance.length}</div>
            <p className="text-xs text-muted-foreground">
              bills scoring 70+ relevance
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Analyzed</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {analyzedBills.length}/{trackedBills.length}
            </div>
            <p className="text-xs text-muted-foreground">
              bills with AI analysis
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Recent Activity</CardTitle>
            <MapPin className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{recentActivity.length}</div>
            <p className="text-xs text-muted-foreground">
              actions in last 14 days
            </p>
          </CardContent>
        </Card>
      </div>

      {/* High Relevance Bills */}
      {highRelevance.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-lg font-semibold flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-red-500" />
            Priority Bills (High Relevance)
          </h3>
          <div className="grid gap-3">
            {highRelevance
              .sort((a, b) => (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0))
              .map((bill) => (
                <Card key={bill.id}>
                  <CardContent className="pt-4 pb-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <Badge variant="outline">{bill.state}</Badge>
                          <Badge variant="secondary">{bill.billNumber}</Badge>
                          <Badge className="bg-red-100 text-red-800 border-red-200">
                            {bill.relevanceScore}/100
                          </Badge>
                        </div>
                        <h4 className="font-semibold text-sm">{bill.title}</h4>
                        {bill.relevanceSummary && (
                          <p className="text-xs text-muted-foreground mt-1">
                            {bill.relevanceSummary}
                          </p>
                        )}
                        {bill.firstAmendmentConcerns && bill.firstAmendmentConcerns.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {bill.firstAmendmentConcerns.map((c) => (
                              <Badge key={c} variant="outline" className="text-xs">
                                {c}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <Badge className={
                        bill.status.toLowerCase().includes("introduced")
                          ? "bg-blue-100 text-blue-800"
                          : "bg-gray-100 text-gray-800"
                      }>
                        {bill.status}
                      </Badge>
                    </div>
                  </CardContent>
                </Card>
              ))}
          </div>
        </div>
      )}

      {/* Recent Activity */}
      {recentActivity.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Recent Activity</h3>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefreshAll}
              disabled={refreshing || !hasLegiscan}
            >
              {refreshing ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              {refreshing ? "Refreshing..." : "Refresh All"}
            </Button>
          </div>
          <div className="space-y-2">
            {recentActivity
              .sort(
                (a, b) =>
                  new Date(b.lastActionDate || 0).getTime() -
                  new Date(a.lastActionDate || 0).getTime()
              )
              .slice(0, 10)
              .map((bill) => (
                <div
                  key={bill.id}
                  className={`text-sm border rounded-lg px-3 py-2 transition-colors ${
                    recentChanges[bill.id] ? "border-amber-300 bg-amber-50" : ""
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Badge variant="outline" className="shrink-0">
                      {bill.state}
                    </Badge>
                    <span className="font-medium shrink-0">{bill.billNumber}</span>
                    <span className="text-muted-foreground truncate flex-1">
                      {bill.lastAction}
                    </span>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {bill.lastActionDate}
                    </span>
                  </div>
                  {recentChanges[bill.id] && (
                    <div className="mt-2 pt-2 border-t border-amber-200 text-xs space-y-1">
                      {recentChanges[bill.id].statusChanged && (
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-amber-800">Status:</span>
                          <span className="line-through text-muted-foreground">{recentChanges[bill.id].oldStatus}</span>
                          <span>→</span>
                          <span className="font-semibold text-amber-900">{recentChanges[bill.id].newStatus}</span>
                        </div>
                      )}
                      {recentChanges[bill.id].actionChanged && (
                        <div className="flex items-start gap-2">
                          <span className="font-medium text-amber-800 shrink-0">Action:</span>
                          <div className="min-w-0">
                            <div className="line-through text-muted-foreground truncate">{recentChanges[bill.id].oldAction}</div>
                            <div className="font-semibold text-amber-900">{recentChanges[bill.id].newAction}</div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {trackedBills.length === 0 && hasLegiscan && (
        <Card>
          <CardContent className="py-12 text-center">
            <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="font-semibold text-lg">No bills tracked yet</h3>
            <p className="text-muted-foreground mt-1">
              Go to the <strong>Discover</strong> tab to search for AI regulation bills and start tracking them.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
