"use client";

import { useState, useEffect } from "react";
import { useApiKeys } from "@/lib/api-keys";
import { useAuth } from "@/lib/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { getDb } from "@/lib/firebase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { KeyRound, Eye, EyeOff, CheckCircle2, XCircle, Loader2, Bell } from "lucide-react";
import { toast } from "sonner";

export function SettingsPanel() {
  const { user } = useAuth();
  const { keys, setKeys, hasLegiscan, hasOpenai } = useApiKeys();
  const [legiscan, setLegiscan] = useState("");
  const [openai, setOpenai] = useState("");
  const [showLegiscan, setShowLegiscan] = useState(false);
  const [showOpenai, setShowOpenai] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  // Notification preferences
  const [notificationEmail, setNotificationEmail] = useState("");
  const [emailNotifications, setEmailNotifications] = useState(false);
  const [prefsSaved, setPrefsSaved] = useState(false);
  const [prefsSaving, setPrefsSaving] = useState(false);

  useEffect(() => {
    setLegiscan(keys.legiscan);
    setOpenai(keys.openai);
  }, [keys]);

  // Load notification preferences from Firestore
  useEffect(() => {
    if (!user) return;
    const loadPrefs = async () => {
      try {
        const docRef = doc(getDb(), "users", user.uid, "settings", "preferences");
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data();
          setNotificationEmail(data.notificationEmail || user.email || "");
          setEmailNotifications(data.emailNotifications === true);
        } else {
          // Default to user's auth email
          setNotificationEmail(user.email || "");
        }
      } catch (err) {
        console.error("Failed to load preferences:", err);
      }
    };
    loadPrefs();
  }, [user]);

  const handleSavePrefs = async () => {
    if (!user) return;
    setPrefsSaving(true);
    try {
      const docRef = doc(getDb(), "users", user.uid, "settings", "preferences");
      await setDoc(docRef, { notificationEmail, emailNotifications }, { merge: true });
      setPrefsSaved(true);
      toast.success("Notification preferences saved.");
      setTimeout(() => setPrefsSaved(false), 2000);
    } catch (err) {
      console.error("Failed to save preferences:", err);
      toast.error("Failed to save preferences.");
    } finally {
      setPrefsSaving(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await setKeys({ legiscan, openai });
      setSaved(true);
      toast.success("API keys saved to your account.");
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      console.error("Failed to save API keys:", err);
      toast.error("Failed to save API keys. Check the console for details.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Settings</h2>
        <p className="text-muted-foreground">
          Configure your API keys. Keys are securely stored in your account.
        </p>
      </div>

      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5" />
              <CardTitle>LegiScan API Key</CardTitle>
              {hasLegiscan ? (
                <CheckCircle2 className="h-4 w-4 text-green-500" />
              ) : (
                <XCircle className="h-4 w-4 text-muted-foreground" />
              )}
            </div>
            <CardDescription>
              Required for searching and tracking bills across all 50 states + federal.{" "}
              <a
                href="https://legiscan.com/legiscan"
                target="_blank"
                rel="noopener noreferrer"
                className="underline text-primary"
              >
                Get a free API key at legiscan.com
              </a>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  type={showLegiscan ? "text" : "password"}
                  placeholder="Enter your LegiScan API key"
                  value={legiscan}
                  onChange={(e) => setLegiscan(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowLegiscan(!showLegiscan)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showLegiscan ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5" />
              <CardTitle>OpenAI API Key</CardTitle>
              {hasOpenai ? (
                <CheckCircle2 className="h-4 w-4 text-green-500" />
              ) : (
                <XCircle className="h-4 w-4 text-muted-foreground" />
              )}
            </div>
            <CardDescription>
              Required for AI-powered relevance analysis of bills. Uses GPT-4o-mini to score bills
              for First Amendment concerns.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  type={showOpenai ? "text" : "password"}
                  placeholder="Enter your OpenAI API key (sk-...)"
                  value={openai}
                  onChange={(e) => setOpenai(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowOpenai(!showOpenai)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showOpenai ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-3">
        <Button onClick={handleSave} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
          Save API Keys
        </Button>
        {saved && (
          <span className="text-sm text-green-600 flex items-center gap-1">
            <CheckCircle2 className="h-4 w-4" /> Saved
          </span>
        )}
      </div>

      {/* Notification Preferences */}
      <div className="grid gap-6 pt-4 border-t">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5" />
              <CardTitle>Email Notifications</CardTitle>
            </div>
            <CardDescription>
              Receive a daily email digest at 8:00 AM EST when any of your tracked bills have status changes.
              No email is sent if there are no updates.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Daily digest emails</p>
                <p className="text-xs text-muted-foreground">
                  {emailNotifications ? "You will receive emails when bills are updated" : "Email notifications are off"}
                </p>
              </div>
              <Switch
                checked={emailNotifications}
                onCheckedChange={setEmailNotifications}
              />
            </div>
            <div>
              <label className="text-sm font-medium">Notification email</label>
              <Input
                type="email"
                placeholder="your@email.com"
                value={notificationEmail}
                onChange={(e) => setNotificationEmail(e.target.value)}
                className="mt-1"
                disabled={!emailNotifications}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Defaults to your sign-in email.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-3">
        <Button onClick={handleSavePrefs} disabled={prefsSaving}>
          {prefsSaving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
          Save Notification Preferences
        </Button>
        {prefsSaved && (
          <span className="text-sm text-green-600 flex items-center gap-1">
            <CheckCircle2 className="h-4 w-4" /> Saved
          </span>
        )}
      </div>
    </div>
  );
}
