/**
 * Integration tests TRUNCATE every table. These checks make sure they can only ever
 * touch a dedicated test database, even if an env file is misconfigured.
 */
export function assertSafeTestDatabase(url: string | undefined, appUrl: string | undefined): string {
  if (!url) throw new Error("TEST_DATABASE_URL must be set for integration tests");
  if (url === appUrl) throw new Error("TEST_DATABASE_URL must differ from DATABASE_URL");
  if (process.env.VERCEL || process.env.VERCEL_ENV) throw new Error("Integration tests must not run inside a Vercel environment");
  let dbName: string;
  try {
    dbName = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  } catch {
    throw new Error("TEST_DATABASE_URL is not a valid connection string");
  }
  // The database name must say it is a test database (e.g. nadisosman_test).
  if (!/test/i.test(dbName)) throw new Error(`Refusing to run tests: database "${dbName}" is not named as a test database`);
  return url;
}
