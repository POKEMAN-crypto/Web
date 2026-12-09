import Image from "next/image";
import { cardImageUrl, imageLoadingProps, type ImageLoading } from "@/lib/catalogue/constants";

interface CardImageProps {
  imageUrl: string | null;
  imageSource: string;
  /** HD picture, used for quality "high" when there is one. */
  hdUrl?: string | null;
  alt: string;
  quality: "low" | "high";
  loading?: ImageLoading;
  sizes?: string;
  className?: string;
}

// Physical card proportions (63 × 88 mm), so space is reserved before the image loads.
const WIDTH = 630;
const HEIGHT = 880;

/**
 * A card picture served straight from where it is stored (TCGdex, pokemontcg.io or our own storage),
 * which already provide sized files, so Next's image optimizer is bypassed.
 */
export function CardImage({ imageUrl, imageSource, hdUrl, alt, quality, loading = "lazy", sizes, className = "" }: CardImageProps) {
  const src = cardImageUrl(imageUrl, imageSource, quality, hdUrl);
  const frame = `aspect-[63/88] w-full rounded-[4.5%/3.2%] ${className}`;

  if (!src) {
    return (
      <div
        role="img"
        aria-label={`${alt} (no image available)`}
        className={`${frame} flex items-center justify-center border border-dashed border-border bg-surface-2 p-3 text-center text-xs text-muted`}
      >
        No image yet
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={WIDTH}
      height={HEIGHT}
      sizes={sizes}
      {...imageLoadingProps(loading)}
      unoptimized
      className={`${frame} h-auto bg-surface-2 object-cover`}
    />
  );
}
