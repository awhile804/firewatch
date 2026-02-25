"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { getDb } from "./firebase";
import { useAuth } from "./auth";
import { encrypt, decrypt, isEncrypted } from "./crypto";

export interface ApiKeys {
  legiscan: string;
  openai: string;
}

interface ApiKeysContextType {
  keys: ApiKeys;
  setKeys: (keys: ApiKeys) => void;
  hasLegiscan: boolean;
  hasOpenai: boolean;
  loading: boolean;
}

const ApiKeysContext = createContext<ApiKeysContextType>({
  keys: { legiscan: "", openai: "" },
  setKeys: () => {},
  hasLegiscan: false,
  hasOpenai: false,
  loading: true,
});

export function ApiKeysProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [keys, setKeysState] = useState<ApiKeys>({ legiscan: "", openai: "" });
  const [loading, setLoading] = useState(true);

  // Load keys from Firestore when user changes
  useEffect(() => {
    if (!user) {
      setKeysState({ legiscan: "", openai: "" });
      setLoading(false);
      return;
    }

    const loadKeys = async () => {
      setLoading(true);
      try {
        const docRef = doc(getDb(), "users", user.uid, "settings", "apiKeys");
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data() as ApiKeys;

          // Decrypt stored keys
          const legiscan = data.legiscan
            ? await decrypt(data.legiscan, user.uid)
            : "";
          const openai = data.openai
            ? await decrypt(data.openai, user.uid)
            : "";

          setKeysState({ legiscan, openai });

          // Migrate: if keys were stored as plaintext, re-encrypt them
          const needsMigration =
            (data.legiscan && !isEncrypted(data.legiscan)) ||
            (data.openai && !isEncrypted(data.openai));
          if (needsMigration) {
            const encrypted = {
              legiscan: legiscan ? await encrypt(legiscan, user.uid) : "",
              openai: openai ? await encrypt(openai, user.uid) : "",
            };
            await setDoc(docRef, encrypted);
          }
        }
      } catch (err) {
        console.error("Failed to load API keys:", err);
      } finally {
        setLoading(false);
      }
    };

    loadKeys();
  }, [user]);

  const setKeys = useCallback(
    async (newKeys: ApiKeys) => {
      if (!user) throw new Error("Not authenticated");

      // Encrypt before writing to Firestore
      const docRef = doc(getDb(), "users", user.uid, "settings", "apiKeys");
      const encrypted = {
        legiscan: newKeys.legiscan ? await encrypt(newKeys.legiscan, user.uid) : "",
        openai: newKeys.openai ? await encrypt(newKeys.openai, user.uid) : "",
      };
      await setDoc(docRef, encrypted);
      setKeysState(newKeys);
    },
    [user]
  );

  return (
    <ApiKeysContext.Provider
      value={{
        keys,
        setKeys,
        hasLegiscan: keys.legiscan.length > 0,
        hasOpenai: keys.openai.length > 0,
        loading,
      }}
    >
      {children}
    </ApiKeysContext.Provider>
  );
}

export function useApiKeys() {
  return useContext(ApiKeysContext);
}
