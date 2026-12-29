import React from "react";

interface HighfiveLogoProps {
  className?: string;
  size?: number;
  showWordmark?: boolean;
}

export default function HighfiveLogo({
  className = "",
  size = 24,
  showWordmark = true,
}: HighfiveLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="28"
          height="28"
          rx="9"
          className="fill-hf-primary"
        />
        {/* Rising momentum bars */}
        <path
          d="M10.5 20.5V15.5M16 20.5V11.5M21.5 20.5V14"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Accent dot */}
        <circle cx="21.5" cy="9.5" r="1.75" fill="white" />
      </svg>

      {showWordmark && (
        <span className="inline-flex items-center gap-1.5 text-xl font-bold tracking-tight text-hf-text">
          highfive
          <span
            aria-hidden="true"
            className="inline-block h-2 w-2 rounded-full bg-hf-primary"
          />
        </span>
      )}
    </span>
  );
}