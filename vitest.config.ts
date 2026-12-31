import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    // Nur die App: Im Projektordner liegen auch ältere Kopien samt Tests.
    dir: "src",
    globals: false,
  },
});
