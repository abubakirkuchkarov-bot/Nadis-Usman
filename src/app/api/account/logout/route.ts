import { route } from "@/server/api";
import { logoutCustomer } from "@/server/auth/customer";

export const POST = route(async () => {
  await logoutCustomer();
  return { ok: true };
});
