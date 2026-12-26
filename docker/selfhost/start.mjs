import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chownSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const { TUNNEL_TOKEN, ...env } = process.env;
if (process.argv[2] === "health") {
  const endpoints = ["http://127.0.0.1:3000/api/ready"];
  if (!env.CLASP_RELAY_URL) endpoints.push("http://127.0.0.1:7360/readyz");
  for (const url of endpoints) {
    const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
    if (!response.ok) process.exit(1);
  }
  process.exit(0);
}

function identity(value) {
  if (!/^[1-9]\d{0,8}$/.test(value)) throw new Error("PUID and PGID must be positive integers");
  return Number(value);
}

const origin = new URL(env.PUBLIC_BASE_URL || "http://localhost:3000");
if (!["http:", "https:"].includes(origin.protocol) || origin.href !== `${origin.origin}/`) {
  throw new Error("PUBLIC_BASE_URL must be an HTTP(S) origin without a path, credentials or query");
}
const tunnelToken = TUNNEL_TOKEN?.trim();
if (tunnelToken && origin.protocol !== "https:") {
  throw new Error("Set PUBLIC_BASE_URL to the HTTPS tunnel origin before enabling Cloudflare");
}
if (!["local", "s3"].includes(env.DOOT_STORAGE)) throw new Error("Set DOOT_STORAGE to local or s3");
if (
  env.DOOT_STORAGE === "s3" &&
  ["ENDPOINT", "BUCKET", "KEY", "SECRET"].some((k) => !env[`SPACES_${k}`])
) {
  throw new Error("Missing SPACES configuration for S3");
}
process.umask(0o077);
mkdirSync(".data", { recursive: true });
if (process.getuid() === 0) {
  const uid = identity(env.PUID || "99");
  const gid = identity(env.PGID || "100");
  chownSync(".data", uid, gid);
  process.setgroups([]);
  process.setgid(gid);
  process.setuid(uid);
}

const secretFile = ".data/session-secret";
if (!env.SESSION_PASSWORD) {
  if (!existsSync(secretFile))
    writeFileSync(secretFile, randomBytes(48).toString("hex"), { flag: "wx" });
  env.SESSION_PASSWORD = readFileSync(secretFile, "utf8").trim();
}
if (env.SESSION_PASSWORD.length < 32)
  throw new Error("SESSION_PASSWORD must be at least 32 characters");
if (!["0", "1"].includes(env.DOOT_TV_NATIVE)) throw new Error("DOOT_TV_NATIVE must be 0 or 1");
const native = env.DOOT_TV_NATIVE === "1";
const localRelay = `${origin.origin.replace(/^http/, "ws")}/relay`;
const children = new Set();
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill("SIGTERM");
  setTimeout(() => {
    for (const child of children) child.kill("SIGKILL");
  }, 8000).unref();
}
function run(file, args, vars, stdio = "inherit") {
  const child = spawn(file, args, { stdio, env: vars });
  children.add(child);
  child.once("error", (error) => {
    console.error(file, error.message);
    stop(1);
  });
  child.once("exit", () => {
    children.delete(child);
    if (!stopping) {
      console.error(file, "stopped unexpectedly");
      stop(1);
    }
  });
}
process.on("SIGTERM", () => stop(0));
process.on("SIGINT", () => stop(0));

const minimal = { PATH: env.PATH, HOME: "/tmp" };
if (!env.CLASP_RELAY_URL) {
  run(
    "clasp-relay",
    ["--host", "127.0.0.1", "--ws-port", "7330", "--health-port", "7360"],
    minimal,
  );
}
run("caddy", ["run", "--config", "/app/Caddyfile", "--adapter", "caddyfile"], {
  ...minimal,
  PUBLIC_BASE_URL: origin.origin,
  DOOT_SCHEME: origin.protocol.slice(0, -1),
});
run(process.execPath, [".output/server/index.mjs"], {
  ...env,
  HOST: "127.0.0.1",
  PORT: "3001",
  PUBLIC_BASE_URL: origin.origin,
  NUXT_PUBLIC_BASE_URL: origin.origin,
  NUXT_PUBLIC_RELAY_URL: env.CLASP_RELAY_URL || localRelay,
  NUXT_PUBLIC_TV_NATIVE: String(native),
  NUXT_PUBLIC_TV_MODE: String(native),
  NUXT_PUBLIC_CAST_APP_ID: env.CAST_APP_ID || "",
});
if (tunnelToken) {
  // Keep credentials out of argv, application environments and connector logs.
  console.log("[doot] Starting Cloudflare Tunnel");
  run(
    "cloudflared",
    ["tunnel", "--no-autoupdate", "--metrics", "127.0.0.1:24983", "run"],
    { ...minimal, TUNNEL_TOKEN: tunnelToken },
    "ignore",
  );
}
