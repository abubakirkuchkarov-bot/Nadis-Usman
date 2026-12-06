import { tk } from "@/lib/admin-i18n";
import { hasPermission, type Permission } from "@/server/permissions";
import type { OrderStatus, StaffRole } from "@/generated/prisma/enums";

/** What a staff member can receive in Telegram. Each person picks their own set in the admin. */
export const STAFF_NOTIFY = ["ORDER_NEW", "ORDER_PAYMENT", "ORDER_PAID", "ORDER_FULFILMENT", "ORDER_CANCELLED", "MARKETING"] as const;
export type StaffNotify = (typeof STAFF_NOTIFY)[number];

export const NOTIFY_LABEL: Record<StaffNotify, string> = {
  ORDER_NEW: tk("Новые заказы"),
  ORDER_PAYMENT: tk("Проверка оплаты"),
  ORDER_PAID: tk("Оплата подтверждена"),
  ORDER_FULFILMENT: tk("Сборка и доставка"),
  ORDER_CANCELLED: tk("Отмены и возвраты"),
  MARKETING: tk("Маркетинг"),
};

export const NOTIFY_HINT: Record<StaffNotify, string> = {
  ORDER_NEW: tk("Состав заказа, клиент, сумма и доставка"),
  ORDER_PAYMENT: tk("Оплата проверяется или снова ожидается"),
  ORDER_PAID: tk("Заказ оплачен — можно собирать"),
  ORDER_FULFILMENT: tk("В обработке, упакован, отправлен, доставлен"),
  ORDER_CANCELLED: tk("В том числе автоотмена по истечении резерва"),
  MARKETING: tk("Брошенные корзины и «снова в наличии»"),
};

/** A person only receives what their role is allowed to see in the admin. */
const NOTIFY_PERMISSION: Record<StaffNotify, Permission> = {
  ORDER_NEW: "orders.view",
  ORDER_PAYMENT: "orders.view",
  ORDER_PAID: "orders.view",
  ORDER_FULFILMENT: "orders.view",
  ORDER_CANCELLED: "orders.view",
  MARKETING: "marketing.edit",
};

export function allowedNotify(role: StaffRole): StaffNotify[] {
  return STAFF_NOTIFY.filter((k) => hasPermission(role, NOTIFY_PERMISSION[k]));
}

/** Suggested set when a person connects Telegram for the first time. */
const ROLE_DEFAULT: Record<StaffRole, StaffNotify[]> = {
  OWNER: ["ORDER_NEW", "ORDER_PAYMENT", "ORDER_PAID", "ORDER_FULFILMENT", "ORDER_CANCELLED", "MARKETING"],
  MANAGER: ["ORDER_NEW", "ORDER_PAYMENT", "ORDER_PAID", "ORDER_CANCELLED"],
  WAREHOUSE: ["ORDER_PAID", "ORDER_CANCELLED"],
  MARKETER: ["MARKETING"],
};

export function defaultNotify(role: StaffRole): StaffNotify[] {
  return ROLE_DEFAULT[role].filter((k) => allowedNotify(role).includes(k));
}

/** Which notification type an order status change belongs to. */
export function notifyForStatus(to: OrderStatus): StaffNotify {
  switch (to) {
    case "AWAITING_PAYMENT":
    case "PAYMENT_UNDER_REVIEW":
      return "ORDER_PAYMENT";
    case "PAYMENT_CONFIRMED":
      return "ORDER_PAID";
    case "CANCELLED":
    case "REFUNDED":
      return "ORDER_CANCELLED";
    default:
      return "ORDER_FULFILMENT";
  }
}

export function isStaffNotify(v: string): v is StaffNotify {
  return (STAFF_NOTIFY as readonly string[]).includes(v);
}

/** Telegram chat ids are integers (groups and channels are negative). */
export const CHAT_ID_RE = /^-?\d{5,20}$/;
