"use client";

type Item = { id: string; name: string; price: number; quantity?: number; variant?: string };
type EventName = "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase" | "AddToWishlist" | "Search" | "Lead";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    gtag?: (...args: unknown[]) => void;
  }
}

const GA_MAP: Record<EventName, string> = {
  ViewContent: "view_item",
  AddToCart: "add_to_cart",
  InitiateCheckout: "begin_checkout",
  Purchase: "purchase",
  AddToWishlist: "add_to_wishlist",
  Search: "search",
  Lead: "generate_lead",
};

/** Sends the same commerce event to Meta Pixel and GA4 (only if they are configured). */
export function track(event: EventName, data: { items?: Item[]; value?: number; orderId?: string; query?: string } = {}) {
  try {
    const value = data.value ?? data.items?.reduce((s, i) => s + i.price * (i.quantity ?? 1), 0);
    window.fbq?.("track", event, {
      content_ids: data.items?.map((i) => i.id),
      content_type: "product",
      value,
      currency: "UZS",
      num_items: data.items?.reduce((s, i) => s + (i.quantity ?? 1), 0),
      search_string: data.query,
      ...(data.orderId ? { order_id: data.orderId } : {}),
    });
    window.gtag?.("event", GA_MAP[event], {
      currency: "UZS",
      value,
      transaction_id: data.orderId,
      search_term: data.query,
      items: data.items?.map((i) => ({ item_id: i.id, item_name: i.name, price: i.price, quantity: i.quantity ?? 1, item_variant: i.variant })),
    });
  } catch {
    /* analytics must never break the shop */
  }
}
