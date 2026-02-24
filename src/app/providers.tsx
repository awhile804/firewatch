"use client";

import { AuthProvider } from "@/lib/auth";
import { ApiKeysProvider } from "@/lib/api-keys";
import { BillsProvider } from "@/lib/bills";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <ApiKeysProvider>
        <BillsProvider>{children}</BillsProvider>
      </ApiKeysProvider>
    </AuthProvider>
  );
}
