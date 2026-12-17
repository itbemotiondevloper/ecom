import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";

const cache = await mkdtemp(join(tmpdir(), "bemotion-firebase-"));
let result = 1;
try {
  const child = spawn(process.execPath, [resolve("node_modules/firebase-tools/lib/bin/firebase.js"), "emulators:exec", "--project", "demo-bemotion", "--only", "auth,firestore", "npm run test:integration"], {
    stdio: "inherit", windowsHide: true,
    env: { ...process.env, XDG_CONFIG_HOME: cache },
  });
  result = await new Promise((resolveExit, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => resolveExit(code ?? 1));
  });
} finally {
  await rm(cache, { recursive: true, force: true });
}
process.exitCode = result;
