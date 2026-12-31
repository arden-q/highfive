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
    <span className={`hf-logo ${className}`}>
      <svg
        width={size * 1.35}
        height={size}
        viewBox="0 0 36 26"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M3 22L11 4 M14 22L22 4 M25 22L33 4"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </svg>
      {showWordmark && <span>highfive</span>}
    </span>
  );
}
