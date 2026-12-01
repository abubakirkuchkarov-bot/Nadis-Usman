import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { AppError } from "./errors";
import { ForbiddenError } from "./permissions";
import { fieldErrors } from "@/lib/validation";
import { ImageError } from "./media/process";

/**
 * CSRF defence for cookie-authenticated JSON endpoints: state-changing requests
 * must come from our own origin (browsers always send Origin on POST/PATCH/DELETE).
 */
export function sameOrigin(req: NextRequest): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return true;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

type Handler<C> = (req: NextRequest, ctx: C) => Promise<Response | unknown>;

export function route<C = unknown>(handler: Handler<C>) {
  return async (req: NextRequest, ctx: C): Promise<Response> => {
    try {
      if (!sameOrigin(req)) return NextResponse.json({ error: "FORBIDDEN_ORIGIN" }, { status: 403 });
      const out = await handler(req, ctx);
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function errorResponse(e: unknown): Response {
  if (e instanceof AppError) return NextResponse.json({ error: e.code, details: e.details }, { status: e.status });
  if (e instanceof ForbiddenError) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  if (e instanceof ImageError) return NextResponse.json({ error: e.code }, { status: 422 });
  if (e instanceof ZodError) return NextResponse.json({ error: "INVALID_INPUT", fields: fieldErrors(e) }, { status: 422 });
  console.error("[api]", e);
  return NextResponse.json({ error: "GENERIC" }, { status: 500 });
}

export async function parseJson<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  const body = await req.json().catch(() => null);
  return schema.parse(body);
}
