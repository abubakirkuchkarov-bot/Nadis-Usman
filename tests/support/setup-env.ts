import "dotenv/config";
import { assertSafeTestDatabase } from "./test-db-guard";

// Integration tests always run against the dedicated test database, never DATABASE_URL from .env.
const testUrl = process.env.TEST_DATABASE_URL;
const appUrl = process.env.DATABASE_URL === testUrl ? undefined : process.env.DATABASE_URL;
process.env.DATABASE_URL = assertSafeTestDatabase(testUrl, appUrl);
(process.env as Record<string, string>).NODE_ENV = "test";
