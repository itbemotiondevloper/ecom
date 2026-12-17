import { readFileSync } from "node:fs";
import { GoogleAuth } from "google-auth-library";

const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!keyPath) throw new Error("GOOGLE_APPLICATION_CREDENTIALS is not set");
const serviceAccount = JSON.parse(readFileSync(keyPath, "utf8")) as { project_id: string };
const googleAuth = new GoogleAuth({ keyFile: keyPath, scopes: ["https://www.googleapis.com/auth/cloud-platform", "https://www.googleapis.com/auth/identitytoolkit", "https://www.googleapis.com/auth/firebase"] });
const token = (await (await googleAuth.getClient()).getAccessToken()).token;
const project = serviceAccount.project_id;

async function request(method: string, url: string, body?: unknown) {
  const response = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  process.stdout.write(`${method} ${url.replace(`https://identitytoolkit.googleapis.com`, "")} -> ${response.status} ${(await response.text()).slice(0, 300)}\n`);
  return response;
}

// Native (free-tier) provider configuration: enable Email/Password sign-in and allow localhost.
const configUrl = `https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config`;
await request("GET", configUrl);
await request("PATCH", `${configUrl}?updateMask=signIn.email.enabled,signIn.email.passwordRequired,signIn.anonymous.enabled,authorizedDomains`, {
  signIn: { email: { enabled: true, passwordRequired: true }, anonymous: { enabled: false } },
  authorizedDomains: ["localhost", `${project}.firebaseapp.com`, `${project}.web.app`],
});
await request("GET", configUrl);
