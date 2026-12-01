import type { OrderStatus } from "@/generated/prisma/enums";

export const ORDER_STATUSES = [
  "AWAITING_PAYMENT",
  "PAYMENT_UNDER_REVIEW",
  "PAYMENT_CONFIRMED",
  "PROCESSING",
  "PACKED",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "REFUNDED",
] as const satisfies readonly OrderStatus[];

/** Allowed manual transitions. Anything not listed is rejected by the backend. */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  AWAITING_PAYMENT: ["PAYMENT_UNDER_REVIEW", "PAYMENT_CONFIRMED", "CANCELLED"],
  PAYMENT_UNDER_REVIEW: ["PAYMENT_CONFIRMED", "AWAITING_PAYMENT", "CANCELLED"],
  PAYMENT_CONFIRMED: ["PROCESSING", "PACKED", "CANCELLED", "REFUNDED"],
  PROCESSING: ["PACKED", "CANCELLED", "REFUNDED"],
  PACKED: ["SHIPPED", "PROCESSING", "CANCELLED", "REFUNDED"],
  SHIPPED: ["DELIVERED", "REFUNDED"],
  DELIVERED: ["REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
};

/** Statuses in which stock is still held by the order. */
export const STOCK_HOLDING: OrderStatus[] = [
  "AWAITING_PAYMENT",
  "PAYMENT_UNDER_REVIEW",
  "PAYMENT_CONFIRMED",
  "PROCESSING",
  "PACKED",
];

/** Statuses that count as revenue (money actually confirmed by staff). */
export const PAID_STATUSES: OrderStatus[] = [
  "PAYMENT_CONFIRMED",
  "PROCESSING",
  "PACKED",
  "SHIPPED",
  "DELIVERED",
];

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

/** Customer-facing progress step (0..4) for the order timeline. */
export function progressStep(status: OrderStatus): number {
  switch (status) {
    case "AWAITING_PAYMENT":
    case "PAYMENT_UNDER_REVIEW":
      return 0;
    case "PAYMENT_CONFIRMED":
    case "PROCESSING":
      return 1;
    case "PACKED":
      return 2;
    case "SHIPPED":
      return 3;
    case "DELIVERED":
      return 4;
    default:
      return -1;
  }
}
