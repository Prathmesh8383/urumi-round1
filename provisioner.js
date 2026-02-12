// provisioner.js
// Minimal k8s provisioner for Round-1: namespace isolation + quota/limits + helm install + readiness polling
// Works on Windows if kubectl/helm are in PATH.

const { spawn } = require("child_process");

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], ...opts });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d.toString()));
    p.stderr.on("data", (d) => (err += d.toString()));
    p.on("close", (code) => {
      if (code === 0) resolve({ out, err });
      else reject(new Error(`${cmd} ${args.join(" ")} failed (${code})\n${err || out}`));
    });
  });
}

async function ensureNamespace(ns) {
  try {
    await run("kubectl", ["get", "ns", ns]);
  } catch {
    await run("kubectl", ["create", "ns", ns]);
  }
}

function quotaYaml(plan = "starter") {
  // You can tune per plan
  const cpuReq = plan === "starter" ? "500m" : "2";
  const memReq = plan === "starter" ? "1Gi" : "4Gi";
  const cpuLim = plan === "starter" ? "1" : "4";
  const memLim = plan === "starter" ? "2Gi" : "8Gi";

  return `
apiVersion: v1
kind: ResourceQuota
metadata:
  name: store-quota
spec:
  hard:
    requests.cpu: "${cpuReq}"
    requests.memory: "${memReq}"
    limits.cpu: "${cpuLim}"
    limits.memory: "${memLim}"
    pods: "10"
`;
}

function limitRangeYaml() {
  return `
apiVersion: v1
kind: LimitRange
metadata:
  name: store-limits
spec:
  limits:
  - type: Container
    default:
      cpu: "300m"
      memory: "768Mi"
    defaultRequest:
      cpu: "100m"
      memory: "256Mi"
`;
}

async function applyYaml(ns, yaml) {
  await run("kubectl", ["apply", "-n", ns, "-f", "-"], { input: yaml });
}

// Spawn wrapper that supports stdin input
async function kubectlApplyFromStdin(ns, yaml) {
  return new Promise((resolve, reject) => {
    const p = spawn("kubectl", ["apply", "-n", ns, "-f", "-"], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d.toString()));
    p.stderr.on("data", (d) => (err += d.toString()));
    p.stdin.write(yaml);
    p.stdin.end();
    p.on("close", (code) => {
      if (code === 0) resolve({ out, err });
      else reject(new Error(`kubectl apply failed (${code})\n${err || out}`));
    });
  });
}

async function installWordpress({ release, ns, host, storageClass }) {
  // Bitnami WordPress chart; WooCommerce can be installed inside WP later (plugin),
  // but for Round-1 platform demo, the main goal is isolation + provisioning.
  // If you REQUIRE Woo preinstalled, we can add post-install exec into the WP pod.
  const args = [
    "upgrade",
    "--install",
    release,
    "bitnami/wordpress",
    "-n",
    ns,
    "--set",
    `ingress.enabled=true`,
    "--set",
    `ingress.ingressClassName=traefik`,
    "--set",
    `ingress.hostname=${host}`,
    "--set",
    `service.type=ClusterIP`,
    "--set",
    `wordpressUsername=admin`,
    "--set",
    `wordpressPassword=admin`,
    "--set",
    `mariadb.auth.rootPassword=root`,
    "--set",
    `mariadb.auth.password=bn_wordpress`,
    "--set",
    `mariadb.primary.persistence.storageClass=${storageClass}`,
    "--set",
    `persistence.storageClass=${storageClass}`,
  ];
  await run("helm", args);
}

async function waitForReady(ns, timeoutMs = 10 * 60 * 1000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    // Ready if any deployment in ns has ready replicas > 0
    try {
      const { out } = await run("kubectl", ["get", "deploy", "-n", ns, "-o", "json"]);
      const j = JSON.parse(out);
      const ok = (j.items || []).some((d) => (d.status?.readyReplicas || 0) > 0);
      if (ok) return;
    } catch {
      // ignore transient
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`Timeout waiting for readiness in namespace ${ns}`);
}

async function provisionStore({ id, plan, baseDomain, storageClass }) {
  const ns = `store-${id}`;
  const release = `store-${id}`;
  const host = `store-${id}.${baseDomain}`;

  await ensureNamespace(ns);

  // Apply quota/limits
  await kubectlApplyFromStdin(ns, quotaYaml(plan));
  await kubectlApplyFromStdin(ns, limitRangeYaml());

  // Helm install
  await installWordpress({ release, ns, host, storageClass });

  // Poll readiness
  await waitForReady(ns);

  return { ns, host };
}

async function deleteStore({ id }) {
  const ns = `store-${id}`;
  const release = `store-${id}`;

  try {
    await run("helm", ["uninstall", release, "-n", ns]);
  } catch (e) {
    // ignore
  }

  try {
    await run("kubectl", ["delete", "ns", ns, "--wait=false"]);
  } catch (e) {
    // ignore
  }
}

module.exports = { provisionStore, deleteStore };
  

