import { afterEach, describe, expect, it, vi } from "vitest";
import { s3Config } from "@/server/media/storage";

afterEach(() => vi.unstubAllEnvs());

describe("s3Config", () => {
  it("uses the Neon integration variables when no S3_* keys are set", () => {
    vi.stubEnv("S3_ACCESS_KEY_ID", "");
    vi.stubEnv("AWS_ACCESS_KEY_ID", "neon-id");
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "neon-secret");
    vi.stubEnv("AWS_REGION", "eu-central-1");
    vi.stubEnv("AWS_ENDPOINT_URL_S3", "https://neon.example");
    expect(s3Config()).toEqual({ region: "eu-central-1", endpoint: "https://neon.example", forcePathStyle: true, accessKeyId: "neon-id", secretAccessKey: "neon-secret" });
  });

  it("never mixes hand-set S3_* keys with AWS_* ones", () => {
    vi.stubEnv("S3_ACCESS_KEY_ID", "r2-id");
    vi.stubEnv("S3_SECRET_ACCESS_KEY", "");
    vi.stubEnv("S3_REGION", "");
    vi.stubEnv("S3_ENDPOINT", "https://r2.example");
    vi.stubEnv("S3_FORCE_PATH_STYLE", "false");
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "neon-secret");
    vi.stubEnv("AWS_REGION", "eu-central-1");
    expect(s3Config()).toEqual({ region: "auto", endpoint: "https://r2.example", forcePathStyle: false, accessKeyId: "r2-id", secretAccessKey: "" });
  });
});
