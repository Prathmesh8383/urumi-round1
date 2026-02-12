export type StoreStatus =
  | "CREATING"
  | "READY"
  | "DELETING"
  | "FAILED"
  | "UNKNOWN";

export type Store = {
  name: string; // backend: id
  namespace: string; // derived: store-<id>
  status: StoreStatus; // normalized from "Ready"
  createdAt?: string;
  url?: string;
  message?: string;
};

export type CreateStoreInput = {
  name: string;
  plan: "starter" | "pro";
};
