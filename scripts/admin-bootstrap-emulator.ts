import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { bootstrapEmulatorSuperAdmin } from "../src/server/services/admin-bootstrap";

async function promptLine(label: string, defaultValue?: string): Promise<string> {
  const readline = createInterface({ input: stdin, output: stdout });
  try { return (await readline.question(defaultValue ? `${label} [${defaultValue}]: ` : `${label}: `)).trim() || defaultValue || ""; }
  finally { readline.close(); }
}

async function promptSecret(label: string): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") throw new Error("Bootstrap password input requires an interactive terminal; no password was read.");
  stdout.write(`${label}: `);
  const input = stdin;
  input.setRawMode(true);
  input.resume();
  const chunks: string[] = [];
  try {
    while (true) {
      const value = await new Promise<string>((resolve) => input.once("data", (chunk: Buffer) => resolve(chunk.toString("utf8"))));
      if (value === "\u0003") throw new Error("Bootstrap cancelled.");
      if (value === "\r" || value === "\n") break;
      if (value === "\u007f" || value === "\b") chunks.pop();
      else if (value.length === 1 && value >= " ") chunks.push(value);
    }
    stdout.write("\r\n");
    return chunks.join("");
  } finally { input.setRawMode(false); input.pause(); }
}

async function main(): Promise<void> {
  const email = await promptLine("Administrator email");
  const displayName = await promptLine("Administrator display name");
  const password = await promptSecret("Password (minimum 12 characters; input hidden)");
  const passwordAgain = await promptSecret("Confirm password");
  if (password !== passwordAgain) throw new Error("Passwords did not match.");
  const linkExisting = await promptLine("Link/elevate an existing Firebase identity? Type LINK to confirm", "NO");
  const result = await bootstrapEmulatorSuperAdmin(email, displayName, password, linkExisting === "LINK");
  stdout.write(`${result.alreadyProvisioned ? "Super Admin is already provisioned" : "Super Admin provisioned"}. UID: ${result.uid}\n`);
}

main().catch((error: unknown) => {
  stdout.write(`${error instanceof Error ? error.message : "Bootstrap failed"}\n`);
  process.exitCode = 1;
});
