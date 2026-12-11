import React from "react";

interface LogoProps {
  height?: number | string;
  className?: string;
  /** @deprecated no longer used */
  variant?: "light" | "dark";
  /** @deprecated no longer used */
  showWordmark?: boolean;
}

export function Logo({ height = 36, className = "" }: LogoProps) {
  return (
    <img
      src="/brand/osa-logo.webp"
      alt="One Stock Academy"
      className={`select-none w-auto ${className}`}
      style={{ height }}
      draggable={false}
    />
  );
}