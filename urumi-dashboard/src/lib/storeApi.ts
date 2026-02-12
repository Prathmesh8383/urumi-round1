import { api } from "./api";
import type { CreateStoreInput, Store, StoreStatus } from "./types";

/**
 * Backend:
 * GET  /stores        -> [{ id, engine, status:"Ready", url, createdAt, lastError }]
 * POST /stores        -> creates store
 * DELETE /stores/:id  -> deletes store
 * NOTE: no GET /stores/:id
 */

function normalizeStatus(s: any): StoreStatus {
  const v = String(s || "").toUpperCase().trim();

  if (v.includes("READY") || v.includes("RUNNING")) return "READY";
  if (v.includes("CREATE") || v.includes("PROVISION")) return "CREATING";
  if (v.includes("DELETE") || v.includes("DELET")) return "DELETING";
  if (v.includes("FAIL") || v.includes("ERROR")) return "FAILED";

  return "UNKNOWN";
}

function toNamespaceFromId(id: string): string {
  // Your k8s namespaces show: store-urumi-xxxxxx
  return `store-${id}`;
}

function normalizeStore(raw: any): Store {
  const id = String(raw?.id || raw?.name || "unknown");
  return {
    name: id,
    namespace: raw?.namespace || toNamespaceFromId(id),
    status: normalizeStatus(raw?.status),
    createdAt: raw?.createdAt,
    url: raw?.url,
    message: raw?.lastError || undefined,
  };
}

export async function listStores(): Promise<Store[]> {
  const res = await api.get("/stores");
  const data = res.data;
  if (!Array.isArray(data)) return [];
  return data.map(normalizeStore);
}

export async function createStore(input: CreateStoreInput): Promise<Store> {
  // Payload that generally works for your server.js style:
  // id is the key field based on your GET response.
  const payload: any = {
    id: input.name,
    engine: "woocommerce",
    plan: input.plan, // harmless if backend ignores
  };

  const res = await api.post("/stores", payload);
  return normalizeStore(res.data);
}

export async function deleteStore(id: string): Promise<void> {
  await api.delete(`/stores/${encodeURIComponent(id)}`);
}
