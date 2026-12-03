import { tk } from "./index";

export const ROLE_LABEL = { OWNER: tk("Владелец"), MANAGER: tk("Менеджер"), WAREHOUSE: tk("Склад"), MARKETER: tk("Маркетолог") } as const;

export const ROLE_HINT = {
  OWNER: tk("полный доступ"),
  MANAGER: tk("заказы, оплаты, клиенты"),
  WAREHOUSE: tk("товары, остатки, отгрузка"),
  MARKETER: tk("скидки, промокоды, контент"),
} as const;

/** Human names for permissions (staff page matrix). */
export const PERMISSION_LABEL: Record<string, string> = {
  "dashboard.view": tk("Обзор"),
  "products.view": tk("Просмотр товаров"),
  "products.edit": tk("Редактирование товаров и фото"),
  "categories.edit": tk("Категории, цвета, размеры"),
  "inventory.view": tk("Просмотр склада"),
  "inventory.edit": tk("Изменение остатков"),
  "orders.view": tk("Просмотр заказов"),
  "orders.edit": tk("Заметки и данные заказа"),
  "orders.fulfill": tk("Сборка и отправка"),
  "payments.view": tk("Просмотр платежей"),
  "payments.confirm": tk("Подтверждение оплаты"),
  "customers.view": tk("Просмотр клиентов"),
  "customers.edit": tk("Редактирование клиентов"),
  "discounts.edit": tk("Скидки"),
  "promos.edit": tk("Промокоды"),
  "loyalty.edit": tk("Бонусы"),
  "marketing.edit": tk("Маркетинг"),
  "banners.edit": tk("Баннеры"),
  "content.edit": tk("Контент сайта"),
  "analytics.view": tk("Аналитика"),
  "shipping.edit": tk("Доставка"),
  "settings.edit": tk("Настройки"),
  "staff.edit": tk("Сотрудники и роли"),
  "audit.view": tk("Журнал действий"),
};
