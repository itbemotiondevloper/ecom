import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: {
    "@": fileURLToPath(new URL("./src", import.meta.url)),
    "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
  } },
  test: { environment: "node", include: ["tests/unit/**/*.test.ts"], coverage: { reporter: ["text", "html"], include: ["src/lib/**/*.ts", "src/server/**/*.ts"] } },
});
