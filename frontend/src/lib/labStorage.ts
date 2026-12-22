import type { LabFlow } from "./browserEngine";

export type LabAlert = {
  id: string;
  flowId: string;
  classification: string;
  severity: string;
  confidence: number;
  status: "new" | "investigating" | "acknowledged" | "resolved" | "dismissed";
  note: string;
  timestamp: string;
};

export type LabSession = {
  id: string;
  title: string;
  createdAt: string;
  source: "synthetic replay" | "imported";
  modelVersion: string;
  flows: LabFlow[];
  alerts: LabAlert[];
};

const DB_NAME = "neuroshield-browser-lab";
const STORE = "sessions";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Local storage is unavailable."));
  });
}

async function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      let result: T;
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error ?? new Error("Local storage request failed."));
      transaction.onerror = () => reject(transaction.error ?? new Error("Local storage transaction failed."));
      transaction.oncomplete = () => resolve(result);
    });
  } finally { db.close(); }
}

export async function listSessions(): Promise<LabSession[]> {
  const rows = await transact<LabSession[]>("readonly", (store) => store.getAll());
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveSession(session: LabSession): Promise<void> {
  await transact<IDBValidKey>("readwrite", (store) => store.put(session));
}

export async function deleteSession(id: string): Promise<void> {
  await transact<undefined>("readwrite", (store) => store.delete(id));
}

export async function clearSessions(): Promise<void> {
  await transact<undefined>("readwrite", (store) => store.clear());
}
