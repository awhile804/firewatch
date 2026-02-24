"use client";

import { useState, useEffect } from "react";
import { useApiKeys } from "@/lib/api-keys";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { KeyRound, Eye, EyeOff, CheckCircle2, XCircle } from "lucide-react";

export function SettingsPanel() {
  const { keys, setKeys, hasLegiscan, hasOpenai } = useApiKeys();
  const [legiscan, setLegiscan] = useState("");
  const [openai, setOpenai] = useState("");
  const [showLegiscan, setShowLegiscan] = useState(false);
  const [showOpenai, setShowOpenai] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setLegiscan(keys.legiscan);
    setOpenai(keys.openai);
  }, [keys]);

  const handleSave = () => {
    setKeys({ legiscan, openai });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Settings</h2>
        <p className="text-muted-foreground">
          Configure your API keys. Keys are stored locally in your browser and never sent to our servers.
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
        <Button onClick={handleSave}>
          Save API Keys
        </Button>
        {saved && (
          <span className="text-sm text-green-600 flex items-center gap-1">
            <CheckCircle2 className="h-4 w-4" /> Saved
          </span>
        )}
      </div>
    </div>
  );
}
