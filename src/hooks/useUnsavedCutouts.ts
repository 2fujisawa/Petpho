"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

type Cutouts = Record<string, string>;

const STORE = "cutouts";
const KEY = "unsaved";
const KEEP = 30;

function request<T>(mode: IDBTransactionMode, ask: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("petpho", 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const req = ask(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(req.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

// Cutouts that couldn't be stored online, by the URL of the photo they came
// from. They are whole images as data URLs, far too big for localStorage, so
// they are kept in IndexedDB to outlast a refresh.
export function useUnsavedCutouts(): [Cutouts, Dispatch<SetStateAction<Cutouts>>] {
  const [cutouts, setCutouts] = useState<Cutouts>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let left = false;
    request<Cutouts | undefined>("readonly", (store) => store.get(KEY))
      .then((saved) => { if (!left) setCutouts((now) => ({ ...saved, ...now })); })
      .catch(() => {})
      .finally(() => { if (!left) setLoaded(true); });
    return () => { left = true; };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const newest = Object.fromEntries(Object.entries(cutouts).slice(-KEEP));
    request("readwrite", (store) => store.put(newest, KEY)).catch(() => {});
  }, [cutouts, loaded]);

  return [cutouts, setCutouts];
}
