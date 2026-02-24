"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dashboard } from "@/components/dashboard";
import { BillSearch } from "@/components/bill-search";
import { TrackedBills } from "@/components/tracked-bills";
import { SettingsPanel } from "@/components/settings-panel";
import { LoginPage } from "@/components/login-page";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { LayoutDashboard, Search, BookmarkCheck, Settings, LogOut, Loader2 } from "lucide-react";
import { FireTowerIcon } from "@/components/fire-tower-icon";

export default function Home() {
  const { user, loading, signOut } = useAuth();

  // Loading state while Firebase checks auth
  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <FireTowerIcon className="h-12 w-12 text-orange-600" />
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  // Not logged in — show login page
  if (!user) {
    return <LoginPage />;
  }

  // Logged in — show the app
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center gap-3">
              <FireTowerIcon className="h-7 w-7 text-orange-600" />
              <div>
                <h1 className="text-lg font-bold leading-tight">FIREWatch</h1>
                <p className="text-xs text-muted-foreground leading-tight">
                  AI-Powered Legislative Monitoring
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground hidden sm:inline">
                {user.email}
              </span>
              <Button variant="ghost" size="sm" onClick={signOut}>
                <LogOut className="h-4 w-4 mr-1" />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
        <Tabs defaultValue="dashboard" className="space-y-6">
          <TabsList className="grid w-full grid-cols-4 lg:w-auto lg:inline-grid">
            <TabsTrigger value="dashboard" className="gap-2">
              <LayoutDashboard className="h-4 w-4" />
              <span className="hidden sm:inline">Dashboard</span>
            </TabsTrigger>
            <TabsTrigger value="discover" className="gap-2">
              <Search className="h-4 w-4" />
              <span className="hidden sm:inline">Discover</span>
            </TabsTrigger>
            <TabsTrigger value="tracked" className="gap-2">
              <BookmarkCheck className="h-4 w-4" />
              <span className="hidden sm:inline">Tracked</span>
            </TabsTrigger>
            <TabsTrigger value="settings" className="gap-2">
              <Settings className="h-4 w-4" />
              <span className="hidden sm:inline">Settings</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard">
            <Dashboard />
          </TabsContent>

          <TabsContent value="discover">
            <BillSearch />
          </TabsContent>

          <TabsContent value="tracked">
            <TrackedBills />
          </TabsContent>

          <TabsContent value="settings">
            <SettingsPanel />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
