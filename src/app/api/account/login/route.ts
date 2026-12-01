import { route, parseJson } from "@/server/api";
import { loginCustomer } from "@/server/auth/customer";
import { loginSchema } from "@/lib/validation";

export const POST = route(async (req) => {
  const b = await parseJson(req, loginSchema);
  await loginCustomer(b.login, b.password);
  return { ok: true };
});
