import "dotenv/config";
import { assertSafeTestDatabase } from "./test-db-guard";
import { execSync } from "node:child_process";

export default function setup() {
  const url = assertSafeTestDatabase(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL);
  execSync("npx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
}
