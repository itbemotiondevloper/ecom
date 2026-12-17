import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { get } from "node:http";
import { createServer } from "node:net";
import { resolve } from "node:path";
import process from "node:process";
import { homedir } from "node:os";

const cwd = process.cwd();
const nextCli = resolve(cwd, "node_modules/next/dist/bin/next");
const playwrightCli = resolve(cwd, "node_modules/@playwright/test/cli.js");

function availablePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") return reject(new Error("Could not allocate a local port"));
      server.close((error) => error ? reject(error) : resolvePort(address.port));
    });
  });
}

function launch(command, args, env) {
  const child = spawn(command, args, { cwd, env, stdio: "inherit", windowsHide: true });
  const exited = new Promise((resolveExit, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolveExit({ code, signal }));
  });
  return { child, exited };
}

function checkHealth(url) {
  return new Promise((resolveResponse, reject) => {
    const request = get(url, { agent: false, timeout: 1_500 }, (response) => {
      response.resume();
      resolveResponse(response.statusCode === 200);
    });
    request.once("timeout", () => request.destroy(new Error("Health request timed out")));
    request.once("error", reject);
  });
}

async function waitForHealth(server, url) {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (server.child.exitCode !== null) throw new Error(`Next.js exited before becoming ready (${server.child.exitCode})`);
    try {
      if (await checkHealth(`${url}/api/v1/health`)) return;
    } catch {
      // The server is still starting; retry until the bounded startup deadline.
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 300));
  }
  throw new Error("Timed out waiting for the local Next.js health endpoint");
}

async function stopOwnedProcessTree(child) {
  if (child.exitCode !== null || child.signalCode !== null || child.pid === undefined) return true;
  if (process.platform === "win32") {
    // The PID is the Next.js process spawned above; /T is scoped to its descendants.
    const killer = spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    const killFinished = await new Promise((resolveKill) => {
      const timer = setTimeout(() => resolveKill(false), 5_000);
      killer.once("error", () => { clearTimeout(timer); resolveKill(false); });
      killer.once("exit", (code) => { clearTimeout(timer); resolveKill(code === 0); });
    });
    if (!killFinished && killer.exitCode === null && killer.signalCode === null) killer.kill();
  } else {
    child.kill("SIGTERM");
  }
  const exited = await waitForExit(child, 5_000);
  if (exited) return true;
  child.kill("SIGTERM");
  return waitForExit(child, 2_000);
}

function waitForExit(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true);
  return new Promise((resolveExit) => {
    const timer = setTimeout(() => resolveExit(false), timeoutMs);
    child.once("exit", () => { clearTimeout(timer); resolveExit(true); });
  });
}

const port = await availablePort();
const baseUrl = `http://127.0.0.1:${port}`;
const testServerEnv = { ...process.env, SESSION_COOKIE_SECRET: randomBytes(32).toString("base64url") };
let server;
let testProcess;
let exitCode = 1;

try {
  server = launch(process.execPath, [nextCli, "start", "--hostname", "127.0.0.1", "--port", String(port)], testServerEnv);
  await waitForHealth(server, baseUrl);
  process.stdout.write("[e2e] Local production server is ready.\n");
  testProcess = launch(process.execPath, [playwrightCli, "test"], { ...process.env, PLAYWRIGHT_BASE_URL: baseUrl, ...(process.platform === "win32" ? { PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH ?? resolve(homedir(), "AppData/Local/ms-playwright") } : {}) });
  const result = await testProcess.exited;
  exitCode = result.code ?? (result.signal ? 1 : 0);
  process.stdout.write(`[e2e] Playwright process exited with code ${exitCode}.\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : "End-to-end test runner failed"}\n`);
} finally {
  if (server) {
    process.stdout.write("[e2e] Stopping the test-owned Next.js process tree.\n");
    const stopped = await stopOwnedProcessTree(server.child);
    if (!stopped) {
      process.stderr.write("[e2e] Could not confirm termination of the test-owned Next.js server.\n");
      exitCode = 1;
    } else {
      process.stdout.write("[e2e] Test server process tree exited.\n");
    }
  }
}

// Only this short-lived orchestrator exits here; the spawned test server tree was verified above.
process.exit(exitCode);
