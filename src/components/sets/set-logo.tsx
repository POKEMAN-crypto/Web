import Image from "next/image";
import { imageLoadingProps, setAssetUrl, type ImageLoading } from "@/lib/catalogue/constants";

interface SetLogoProps {
  logoUrl: string | null;
  symbolUrl: string | null;
  code: string | null;
  name: string;
  loading?: ImageLoading;
  className?: string;
}

/**
 * A set's logo. Without one, falls back to the set symbol, then the set code,
 * so the set name (always shown next to it) isn't repeated.
 */
export function SetLogo({ logoUrl, symbolUrl, code, name, loading = "lazy", className = "" }: SetLogoProps) {
  const logo = setAssetUrl(logoUrl);
  if (logo) {
    return (
      <Image src={logo} alt={`${name} logo`} width={300} height={110} unoptimized {...imageLoadingProps(loading)} className={`object-contain ${className}`} />
    );
  }

  const symbol = setAssetUrl(symbolUrl);
  if (symbol) {
    return <Image src={symbol} alt="" width={48} height={48} unoptimized {...imageLoadingProps(loading)} className="h-10 w-10 object-contain opacity-90" />;
  }

  return code ? (
    <span aria-hidden="true" className="font-mono text-lg font-semibold tracking-wide text-muted">
      {code}
    </span>
  ) : null;
}
