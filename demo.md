# Urumi Round-1 Demo Script

This document walks through a full end-to-end demo of the store provisioning platform.

---

# 1️⃣ Start the Platform

## Terminal A — Start API

cd ~/backend
npm run api

API should be available at:
http://localhost:3000

---

## Terminal B — Start Dashboard

cd ~/backend/urumi-dashboard
npm run dev

Dashboard:
http://localhost:5173  
(If 5173 is busy, Vite will switch to 5174.)

---

# 2️⃣ Verify Kubernetes Cluster

kubectl get nodes -o wide
kubectl get ingress -A

This confirms:
- k3d cluster is running
- Traefik ingress controller is active

---

# 3️⃣ Create Two Stores

Option A — Using Dashboard UI  
Create:
- urumi-demo-1  
- urumi-demo-2  

Option B — Using API:

curl -X POST http://localhost:3000/stores

-H "Content-Type: application/json"
-d '{"id":"urumi-demo-1","engine":"woocommerce","plan":"starter"}'

curl -X POST http://localhost:3000/stores

-H "Content-Type: application/json"
-d '{"id":"urumi-demo-2","engine":"woocommerce","plan":"starter"}'

---

# 4️⃣ Show Namespace Isolation

kubectl get ns | grep '^store-'

Expected:

store-urumi-demo-1  
store-urumi-demo-2  

Check pods separately:

kubectl get pods -n store-urumi-demo-1
kubectl get pods -n store-urumi-demo-2

Each store runs independently in its own namespace.

---

# 5️⃣ Show Resource Controls

kubectl get ingress -n store-urumi-demo-1 -o wide
kubectl get ingress -n store-urumi-demo-2 -o wide

Open in browser:

http://store-urumi-demo-1.127.0.0.1.nip.io:8081  
http://store-urumi-demo-2.127.0.0.1.nip.io:8081  

Each store has its own isolated WordPress instance.

---

# 7️⃣ Delete One Store

curl -X DELETE http://localhost:3000/stores/urumi-demo-2

Verify namespace cleanup:

kubectl get ns | grep store-urumi-demo-2 || echo "Namespace removed successfully"

This confirms clean teardown.

---

# 8️⃣ Final Status Check

curl http://localhost:3000/stores

Only remaining active stores should be listed.

---

# Demo Summary

This demo proves:

- Namespace isolation per store
- Helm-based provisioning
- Ingress per store
- ResourceQuota and LimitRange enforcement
- Background readiness polling
- Clean deletion
- Multi-tenant design on Kubernetes
