"use server";

import { z } from "zod";
import { adminAction, zf } from "@/server/admin-action";
import { setSetting } from "@/server/settings";

export const saveLoyalty = adminAction(
  "loyalty.edit",
  z.object({ enabled: zf.bool(), earnPercent: z.coerce.number().int().min(0).max(30), maxRedeemPercent: z.coerce.number().int().min(0).max(100) }),
  async (i) => {
    await setSetting("loyalty.enabled", i.enabled);
    await setSetting("loyalty.earnPercent", i.earnPercent);
    await setSetting("loyalty.maxRedeemPercent", i.maxRedeemPercent);
  },
  { action: "loyalty.settings", entity: "Setting" },
);
