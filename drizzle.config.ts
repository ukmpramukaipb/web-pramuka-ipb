import { defineConfig } from "drizzle-kit";

try {
  process.loadEnvFile(".env.local");
} catch {
  // .env.local opsional (CI dapat menyuntik DATABASE_URL langsung).
}

// `drizzle-kit generate` bekerja offline (tanpa DATABASE_URL). `migrate` butuh DATABASE_URL.
export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema/index.ts",
  out: "./lib/db/migrations",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
  strict: true,
  verbose: true,
});
