import axios from "axios";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30_000,
});

export function getErrorMessage(err: unknown): string {
  if (typeof err === "string") return err;

  if (err && typeof err === "object" && "response" in err) {
    const r = (err as any).response;
    const msg =
      r?.data?.message || r?.data?.error || r?.data || r?.statusText || "";
    return typeof msg === "string" ? msg : JSON.stringify(msg);
  }

  if (err && typeof err === "object" && "message" in err) {
    return String((err as any).message);
  }

  return "Something went wrong";
}
