# Urumi Round-1 — Multi-Store Kubernetes Provisioning Platform

## Overview

This project implements a multi-tenant store provisioning platform that dynamically creates isolated WordPress store environments on Kubernetes.

Each store:

- Runs in its own namespace (`store-<id>`)
- Has its own ResourceQuota and LimitRange
- Is deployed using Helm (Bitnami WordPress chart)
- Gets a unique ingress URL
- Can be deleted cleanly via API

The system includes:

- Orchestrator API (Node.js + Express)
- Provisioner (kubectl + helm automation)
- React Dashboard (Vite + TypeScript)
- Kubernetes cluster (k3d)
- Traefik Ingress Controller

---

# Architecture

High-Level Flow:

React Dashboard (Vite)  
        ↓  
Orchestrator API (Express)  
        ↓  
Helm + kubectl provisioning  
        ↓  
Kubernetes (k3d)  
  ├── Namespace: store-<id>  
  │     ├── WordPress  
  │     ├── MariaDB  
  │     ├── ResourceQuota  
  │     ├── LimitRange  
  │     └── Ingress  
  ↓  
Store URL  
http://store-<id>.127.0.0.1.nip.io:8081

---

# Key Design Decisions

## 1️⃣ Namespace Isolation

Each store runs in its own namespace:

store-urumi-demo-1  
store-urumi-demo-2  

Benefits:

- Strong resource isolation
- Clean deletion
- Safer multi-tenant behavior
- Plan-based resource control

---

## 2️⃣ No `helm --wait`

Instead of blocking on `helm --wait`, the orchestrator:

- Triggers helm install
- Polls Kubernetes for readiness
- Updates store status (`Creating → Provisioning → Ready`)

Benefits:

---
## 3️⃣ Resource Control Per Store

Each namespace includes:
- ResourceQuota
- LimitRange

Starter plan example:
- CPU request/limit caps
- Memory request/limit caps
- Pod count limits

---

# Local Setup (k3d)

## 1️⃣ Create Kubernetes cluster




- More reliable in multi-store environments

- Better dashboard UX
- More control over readiness logic
- Avoids long blocking calls

k3d cluster create urumi
--agents 2
-p "8081:80@loadbalancer"
-p "8443:443@loadbalancer"

Verify:

kubectl get nodes -o wide
kubectl cluster-info

---

## 2️⃣ Ensure Traefik (Ingress Controller)

Check:

kubectl get pods -n kube-system | grep -i traefik

If missing:

helm repo add traefik https://traefik.github.io/charts

helm repo update
helm upgrade --install traefik traefik/traefik -n kube-system --create-namespace

---

# Run the Platform

## Terminal A — Start Orchestrator API

cd ~/backend
npm run api

API available at:

http://localhost:3000

---

## Terminal B — Start Dashboard

cd ~/backend/urumi-dashboard
npm run dev

Dashboard available at:

http://localhost:5173

(If 5173 is busy, Vite will switch to 5174 automatically.)

---

# API Endpoints

| Method | Endpoint        | Description |
|--------|-----------------|-------------|
| GET    | /health         | Health check |
| GET    | /stores         | List stores |
| POST   | /stores         | Create store |
| DELETE | /stores/:id     | Delete store |

Example — Create Store:

curl -X POST http://localhost:3000/stores

-H "Content-Type: application/json"
-d '{"id":"urumi-demo-1","engine":"woocommerce","plan":"starter"}'

---

# Store URL Format

http://store-<id>.127.0.0.1.nip.io:8081

Example:

http://store-urumi-demo-1.127.0.0.1.nip.io:8081

---

# Helm Values

Two values files are included:

- values-local.yaml  
  - k3d setup  
  - nip.io domain  
  - local-path storage  
  - minimal resources  

- values-prod.yaml  
  - TLS enabled  
  - autoscaling enabled  
  - production storage class  
  - stronger resource limits  

These values define configuration knobs for:

- Domain
- TLS
- StorageClass
- Resource limits
- Autoscaling
- Ingress behavior

---

# Production Considerations

In a production environment, you would typically add:

- Real DNS (e.g., stores.example.com)
- TLS via cert-manager (Let's Encrypt) or managed certs
- Cloud StorageClass (e.g., gp3, standard, managed CSI)
- External managed database
- HPA autoscaling
- Network policies
- Centralized logging (Prometheus / Grafana / Loki)
- Secret management
- Backup and restore strategy

---

# Demo Instructions

See demo.md for full step-by-step demo script.

---

# Troubleshooting

## Port 3000 already in use (Windows)

netstat -ano | findstr :3000
taskkill //PID <PID> //F

---

## Ingress not opening

docker ps
kubectl get ingress -A
kubectl get pods -n store-<id>

---

## Verify namespace isolation

kubectl get ns | grep '^store-'

---


---

## Reset all stores (cleanup)

kubectl get ns | grep '^store-' | awk '{print $1}' | xargs -r kubectl delete ns

---

# Submission Summary

This implementation demonstrates:

- Multi-tenant namespace isolation
- Plan-based resource enforcement
- Helm-based provisioning
- Ingress per store
- Background readiness polling
- Clean deletion
- Local + production configuration separation
