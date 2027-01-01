interface BrandMarkProps {
  size?: number;
  className?: string;
}

/** Minimal monochrome geometric wordmark emblem. */
export function BrandMark({ size = 28, className = '' }: BrandMarkProps) {
  return (
    <div
      className={`flex items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={Math.round(size * 0.54)}
        height={Math.round(size * 0.54)}
        viewBox="0 0 16 16"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect x="2" y="2" width="12" height="12" rx="2.5" stroke="#fafafa" strokeWidth="1.5" />
        <rect x="6" y="6" width="4" height="4" rx="0.75" fill="#fafafa" />
      </svg>
    </div>
  );
}
