import type { StaffRole, OrderStatus } from "@/generated/prisma/enums";

export const PERMISSIONS = [
  "dashboard.view",
  "products.view",
  "products.edit",
  "categories.edit",
  "inventory.view",
  "inventory.edit",
  "orders.view",
  "orders.edit",
  "orders.fulfill",
  "payments.view",
  "payments.confirm",
  "customers.view",
  "customers.edit",
  "discounts.edit",
  "promos.edit",
  "loyalty.edit",
  "marketing.edit",
  "banners.edit",
  "content.edit",
  "analytics.view",
  "shipping.edit",
  "settings.edit",
  "staff.edit",
  "audit.view",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<StaffRole, readonly Permission[]> = {
  OWNER: PERMISSIONS,
  MANAGER: [
    "dashboard.view",
    "products.view",
    "inventory.view",
    "orders.view",
    "orders.edit",
    "orders.fulfill",
    "payments.view",
    "payments.confirm",
    "customers.view",
    "customers.edit",
    "loyalty.edit",
  ],
  WAREHOUSE: [
    "dashboard.view",
    "products.view",
    "products.edit",
    "categories.edit",
    "inventory.view",
    "inventory.edit",
    "orders.view",
    "orders.fulfill",
  ],
  MARKETER: [
    "dashboard.view",
    "products.view",
    "discounts.edit",
    "promos.edit",
    "loyalty.edit",
    "marketing.edit",
    "banners.edit",
    "content.edit",
    "analytics.view",
  ],
};

export function hasPermission(role: StaffRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function permissionsFor(role: StaffRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

/** Which permission a status change needs. Payment confirmation is the strictest. */
export function permissionForStatus(to: OrderStatus): Permission {
  switch (to) {
    case "PAYMENT_CONFIRMED":
    case "REFUNDED":
      return "payments.confirm";
    case "PACKED":
    case "SHIPPED":
    case "DELIVERED":
    case "PROCESSING":
      return "orders.fulfill";
    default:
      return "orders.edit";
  }
}

export class ForbiddenError extends Error {
  constructor(public permission: string) {
    super(`Forbidden: missing permission ${permission}`);
  }
}
