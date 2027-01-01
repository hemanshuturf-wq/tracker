interface BrandMarkProps {
  size?: number;
  className?: string;
}

/** Crisp geometric signal emblem — replaces playful mascots. */
export function BrandMark({ size = 32, className = '' }: BrandMarkProps) {
  return (
    <div
      className={`relative flex items-center justify-center rounded-lg border border-cyan-400/30 bg-[#0b131d] shadow-[0_0_20px_-6px_rgba(34,211,238,0.45)] ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={Math.round(size * 0.6)}
        height={Math.round(size * 0.6)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M12 2L20 6.6V17.4L12 22L4 17.4V6.6L12 2Z"
          stroke="#22d3ee"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="12" r="2.75" fill="#22d3ee" />
        <path
          d="M12 2V9.2M20 6.6L14.4 10.6M4 6.6L9.6 10.6"
          stroke="#10b981"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeOpacity="0.85"
        />
      </svg>
    </div>
  );
}
