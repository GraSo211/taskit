import Link from "next/link";

export function BrandSymbol() {
  return (
    <span className="brand-symbol" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path d="M12 3.5v17M3.5 12h17M6 6l12 12M18 6 6 18" stroke="currentColor" strokeLinecap="round" strokeWidth="1.65" />
        <circle cx="12" cy="12" r="3.1" fill="currentColor" />
      </svg>
    </span>
  );
}

export function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link className="brand-mark flex items-center gap-3" href={href} aria-label="Taskit, inicio">
      <BrandSymbol />
      <span className="brand-word">Taskit</span>
    </Link>
  );
}
