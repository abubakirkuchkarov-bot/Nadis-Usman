import type { CardImage } from "@/server/catalog";

/** Responsive image using the WebP renditions generated on upload (srcset + lazy loading + blur placeholder). */
export function ProductImage({ image, sizes, priority = false, className = "", fallbackLabel }: { image: CardImage | null; sizes: string; priority?: boolean; className?: string; fallbackLabel?: string }) {
  if (!image) {
    return (
      <div className={`flex items-center justify-center bg-milk ${className}`} role="img" aria-label={fallbackLabel}>
        <span className="font-display text-2xl tracking-[0.3em] text-sand-dark/70">N·O</span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- renditions are pre-optimized at upload time
    <img
      src={image.src}
      srcSet={image.srcSet}
      sizes={sizes}
      alt={image.alt}
      width={image.width ?? undefined}
      height={image.height ?? undefined}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      className={`object-cover ${className}`}
      style={image.blur ? { backgroundImage: `url(${image.blur})`, backgroundSize: "cover" } : undefined}
    />
  );
}
