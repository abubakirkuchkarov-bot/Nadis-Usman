import { route } from "@/server/api";
import { registerCustomer } from "@/server/auth/customer";
import { registerSchema, fieldErrors } from "@/lib/validation";

export const POST = route(async (req) => {
  const parsed = registerSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "INVALID_INPUT", fields: fieldErrors(parsed.error) }, { status: 422 });
  const c = await registerCustomer(parsed.data);
  return { ok: true, id: c.id };
});
