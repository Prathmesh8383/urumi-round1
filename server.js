/* eslint-disable no-console */
const express = require("express");
const fs = require("fs");
const path = require("path");
const { nanoid } = require("nanoid");
const { provisionStore, deleteStore } = require("./provisioner");

// --- Config from env (your existing prints) ---
const BASE_DOMAIN = process.env.BASE_DOMAIN || "127.0.0.1.nip.io";
const INGRESS_PORT = process.env.INGRESS_PORT || "8081";
const STORAGE_CLASS = process.env.STORAGE_CLASS || "local-path";

// State persisted in stores.json (file DB) to avoid native sqlite builds on Windows.
const DB_FILE = path.join(__dirname, "stores.json");

function readDB() {
  try {
    if (!fs.existsSync(DB_FILE)) return [];
    const raw = fs.readFileSync(DB_FILE, "utf8");
    if (!raw.trim()) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (e) {
    console.error("Failed to read DB_FILE:", e);
    return [];
  }
}

function writeDB(items) {
  fs.writeFileSync(DB_FILE, JSON.stringify(items, null, 2), "utf8");
}

function nowIso() {
  return new Date().toISOString();
}

function makeUrl(id) {
  // matches your sample: http://store-urumi-xxxxxx.127.0.0.1.nip.io:8081
  return `http://store-${id}.${BASE_DOMAIN}:${INGRESS_PORT}`;
}

function normalizeStatus(status) {
  // Keep the "Ready" casing you showed
  if (!status) return "Creating";
  return status;
}

const app = express();

// ✅ Needed for POST JSON body
app.use(express.json());

// ✅ CORS for Vite dev server (fixes "Network Error" in browser)
app.use((req, res, next) => {
  const origin = req.headers.origin;

  const allowed =
    !origin ||
    origin.startsWith("http://localhost:") ||
    origin.startsWith("http://127.0.0.1:");

  if (allowed && origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }

  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Credentials", "true");

  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// --- Routes ---
app.get("/health", (req, res) => res.json({ ok: true }));

app.get("/stores", (req, res) => {
  const stores = readDB();
  res.json(stores);
});

app.post("/stores", async (req, res) => {
  // Supports payloads like:
  // { id: "urumi-abc123", engine:"woocommerce", plan:"starter" }
  // or { name:"urumi-abc123" } etc.
  const body = req.body || {};

  const id =
    String(body.id || body.name || "").trim() || `urumi-${nanoid(6)}`;

  const engine = String(body.engine || "woocommerce");
  const plan = body.plan ? String(body.plan) : undefined;

  // Basic DNS-safe validation (same as UI)
  const dnsSafe = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(id) && id.length <= 63;
  if (!dnsSafe) {
    return res.status(400).json({
      error: "Invalid id. Use lowercase letters, numbers, hyphens (max 63).",
    });
  }

  const stores = readDB();
  if (stores.some((s) => s.id === id)) {
    return res.status(409).json({ error: `Store "${id}" already exists` });
  }

  const newStore = {
    id,
    engine,
    status: normalizeStatus("Creating"),
    url: makeUrl(id),
    createdAt: nowIso(),
    lastError: null,
    plan: plan || null,
  };

  stores.unshift(newStore);
  writeDB(stores);

  // ✅ Real provisioning: namespace + quota/limits + helm install + readiness polling
  // Runs async so API responds immediately, but updates status in stores.json.
  (async () => {
    try {
      // set status -> Provisioning immediately
      const latest1 = readDB();
      const idx1 = latest1.findIndex((s) => s.id === id);
      if (idx1 >= 0) {
        latest1[idx1] = {
          ...latest1[idx1],
          status: "Provisioning",
          lastError: null,
        };
        writeDB(latest1);
      }

      await provisionStore({
        id,
        plan: plan || "starter",
        baseDomain: BASE_DOMAIN,
        storageClass: STORAGE_CLASS,
      });

      const latest2 = readDB();
      const idx2 = latest2.findIndex((s) => s.id === id);
      if (idx2 >= 0) {
        latest2[idx2] = {
          ...latest2[idx2],
          status: "Ready",
          lastError: null,
          url: makeUrl(id),
        };
        writeDB(latest2);
      }
    } catch (e) {
      const latest3 = readDB();
      const idx3 = latest3.findIndex((s) => s.id === id);
      if (idx3 >= 0) {
        latest3[idx3] = {
          ...latest3[idx3],
          status: "Error",
          lastError: String(e && e.message ? e.message : e),
        };
        writeDB(latest3);
      }
      console.error("Provisioning failed:", e);
    }
  })();

  res.status(201).json(newStore);
});

app.delete("/stores/:id", async (req, res) => {
  const id = String(req.params.id || "").trim();
  if (!id) return res.status(400).json({ error: "Missing id" });

  const stores = readDB();
  const idx = stores.findIndex((s) => s.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: `Store "${id}" not found` });
  }

  // Trigger k8s cleanup (best-effort)
  try {
    await deleteStore({ id });
  } catch (e) {
    console.error("Delete failed (continuing):", e);
  }

  stores.splice(idx, 1);
  writeDB(stores);

  res.json({ ok: true, id });
});

// --- Start ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`API: http://localhost:${PORT}`);
  console.log(
    `BASE_DOMAIN=${BASE_DOMAIN} INGRESS_PORT=${INGRESS_PORT} STORAGE_CLASS=${STORAGE_CLASS}`
  );
});
