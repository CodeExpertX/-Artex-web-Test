import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { loadEnvConfig } = require("@next/env");

process.env.NODE_ENV = "production";
loadEnvConfig(process.cwd(), false);

const [{ getServerConfigStatus }, { getNvidiaProviderStatus }] = await Promise.all([
  import("../src/lib/env.ts"),
  import("../src/lib/providers/model-config.ts"),
]);
const deploymentEnv = { ...process.env, NODE_ENV: "production" };
const serverStatus = getServerConfigStatus(deploymentEnv);
const providerStatus = getNvidiaProviderStatus(deploymentEnv);
const requireNvidia = process.argv.includes("--require-nvidia");

console.log("Artex production configuration check");

if (serverStatus.ready) {
  console.log("Core server configuration: valid");
} else {
  console.error("Core server configuration: incomplete or invalid");
  if (serverStatus.missing.length) console.error(`  Missing: ${serverStatus.missing.join(", ")}`);
  if (serverStatus.invalid.length) console.error(`  Invalid: ${serverStatus.invalid.join(", ")}`);
  process.exitCode = 1;
}

console.log(`Email verification: ${serverStatus.emailVerificationEnabled ? "enabled" : "disabled"}`);

if (providerStatus.ready) {
  console.log(`NVIDIA provider configuration: valid (${providerStatus.modelLabel})`);
} else {
  const reason = providerStatus.reason === "unsupported-model"
    ? "NVIDIA_MODEL is not in the server-side allowlist"
    : "NVIDIA_API_KEY is not set";
  const report = requireNvidia ? console.error : console.warn;
  report(`NVIDIA provider configuration: disabled (${reason})`);
  if (requireNvidia) process.exitCode = 1;
}

console.log("Connectivity: not tested (this command makes no database, SMTP, or NVIDIA requests)");
