"use client";
import { useStore } from "./store-provider";
import { IconHeart } from "../ui/icons";
import { track } from "@/lib/analytics";

export function WishlistButton({ productId, name, price, className = "" }: { productId: string; name: string; price: number; className?: string }) {
  const { wishlist, toggleWishlist, dict } = useStore();
  const active = wishlist.has(productId);
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? dict.wishlist.remove : dict.wishlist.add}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const added = await toggleWishlist(productId);
        if (added) track("AddToWishlist", { items: [{ id: productId, name, price }] });
      }}
      className={`grid size-10 place-items-center rounded-full bg-ivory/85 text-ink backdrop-blur transition hover:bg-ivory ${className}`}
    >
      <IconHeart filled={active} className={`size-[18px] transition ${active ? "scale-110 text-ink" : ""}`} />
    </button>
  );
}
