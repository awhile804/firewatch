"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  updateDoc,
} from "firebase/firestore";
import { getDb } from "./firebase";
import { useAuth } from "./auth";

export interface Bill {
  id: string;
  legiscanBillId?: number;
  state: string;
  billNumber: string;
  title: string;
  description?: string;
  status: string;
  statusDate?: string;
  url?: string;
  lastAction?: string;
  lastActionDate?: string;
  sponsors?: string[];
  subjects?: string[];
  relevanceScore?: number;
  relevanceSummary?: string;
  firstAmendmentConcerns?: string[];
  tracked: boolean;
  discoveredAt: string;
  lastChecked?: string;
  sessionId?: number;
  textUrl?: string;
}

interface BillsContextType {
  bills: Bill[];
  addBill: (bill: Bill) => void;
  removeBill: (id: string) => void;
  updateBill: (id: string, updates: Partial<Bill>) => void;
  getBill: (id: string) => Bill | undefined;
  trackedBills: Bill[];
  discoveredBills: Bill[];
  loading: boolean;
}

const BillsContext = createContext<BillsContextType>({
  bills: [],
  addBill: () => {},
  removeBill: () => {},
  updateBill: () => {},
  getBill: () => undefined,
  trackedBills: [],
  discoveredBills: [],
  loading: true,
});

function billsCollection(uid: string) {
  return collection(getDb(), "users", uid, "bills");
}

// Firestore rejects undefined values — JSON round-trip removes them at all levels
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toFirestore(obj: any): Record<string, any> {
  return JSON.parse(JSON.stringify(obj));
}

export function BillsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);

  // Load bills from Firestore when user changes
  useEffect(() => {
    if (!user) {
      setBills([]);
      setLoading(false);
      return;
    }

    const loadBills = async () => {
      setLoading(true);
      try {
        const snapshot = await getDocs(billsCollection(user.uid));
        const loaded: Bill[] = [];
        snapshot.forEach((doc) => {
          loaded.push(doc.data() as Bill);
        });
        setBills(loaded);
      } catch (err) {
        console.error("Failed to load bills:", err);
      } finally {
        setLoading(false);
      }
    };

    loadBills();
  }, [user]);

  const addBill = useCallback(
    async (bill: Bill) => {
      // Check for duplicates locally
      if (bills.find((b) => b.id === bill.id)) return;

      if (!user) throw new Error("Not authenticated");

      // Write to Firestore FIRST — only update local state on success
      const docRef = doc(getDb(), "users", user.uid, "bills", bill.id);
      await setDoc(docRef, toFirestore(bill));
      setBills((prev) => {
        if (prev.find((b) => b.id === bill.id)) return prev;
        return [...prev, bill];
      });
    },
    [user, bills]
  );

  const removeBill = useCallback(
    async (id: string) => {
      if (!user) throw new Error("Not authenticated");

      // Delete from Firestore FIRST
      const docRef = doc(getDb(), "users", user.uid, "bills", id);
      await deleteDoc(docRef);
      setBills((prev) => prev.filter((b) => b.id !== id));
    },
    [user]
  );

  const updateBill = useCallback(
    async (id: string, updates: Partial<Bill>) => {
      if (!user) throw new Error("Not authenticated");

      // Write to Firestore FIRST
      const docRef = doc(getDb(), "users", user.uid, "bills", id);
      await updateDoc(docRef, toFirestore(updates));
      setBills((prev) =>
        prev.map((b) => (b.id === id ? { ...b, ...updates } : b))
      );
    },
    [user]
  );

  const getBill = useCallback(
    (id: string) => bills.find((b) => b.id === id),
    [bills]
  );

  const trackedBills = bills.filter((b) => b.tracked);
  const discoveredBills = bills.filter((b) => !b.tracked);

  return (
    <BillsContext.Provider
      value={{ bills, addBill, removeBill, updateBill, getBill, trackedBills, discoveredBills, loading }}
    >
      {children}
    </BillsContext.Provider>
  );
}

export function useBills() {
  return useContext(BillsContext);
}
