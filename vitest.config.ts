import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

// Dua proyek: domain/unit murni di Node, komponen React di jsdom.
export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  resolve: {
    // `server-only` melempar galat di luar bundler Next.js; di uji ia diganti modul kosong.
    alias: { "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)) },
  },
  test: {
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      include: ["lib/**/*.ts", "components/patterns/**/*.tsx"],
      reporter: ["text", "html"],
    },
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          // Uji integrasi memuat modul route secara dinamis dan menyiapkan berkas besar; 5 detik terlalu ketat saat paralel.
          testTimeout: 20_000,
          include: ["tests/domain/**/*.test.ts", "tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "jsdom",
          environment: "jsdom",
          include: ["tests/unit/**/*.test.tsx"],
        },
      },
    ],
  },
});
