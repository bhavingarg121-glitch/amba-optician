import React from "react";
import { cn } from "@/lib/utils";

interface AmbaLogoProps {
  className?: string;
  showTagline?: boolean;
  light?: boolean;
}

export function AmbaLogo({
  className,
  showTagline = false,
  light = false,
}: AmbaLogoProps) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      {/* Minimal eye symbol combined with an optical frame */}
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0b1f3a] to-[#1d63ed] shadow-sm">
        <svg
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-6 w-6"
          aria-hidden="true"
        >
          {/* Optical Frame Silhouette */}
          <path
            d="M5 18.5C5 15.5 7.2 13.5 10.5 13.5H15.5C17.5 13.5 18.8 14.8 19.3 16.5H20.7C21.2 14.8 22.5 13.5 24.5 13.5H29.5C32.8 13.5 35 15.5 35 18.5V21C35 24.3 32.3 26.5 29 26.5H25C22.2 26.5 20.5 24.8 20.2 22.2H19.8C19.5 24.8 17.8 26.5 15 26.5H11C7.7 26.5 5 24.3 5 21V18.5Z"
            stroke="white"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Minimal Eye Iris / Pupil */}
          <circle cx="12.5" cy="20" r="2.3" fill="white" />
          <circle cx="27.5" cy="20" r="2.3" fill="white" />
          {/* Temple hints */}
          <path
            d="M3 18H5M35 18H37"
            stroke="#93C5FD"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="flex flex-col">
        <span
          className={cn(
            "text-base font-bold tracking-tight leading-tight",
            light ? "text-white" : "text-[#0b1f3a]"
          )}
        >
          Amba Optician
        </span>
        {showTagline && (
          <span
            className={cn(
              "text-[11px] font-medium tracking-wide",
              light ? "text-blue-200" : "text-slate-500"
            )}
          >
            Your Vision. Our Care. Always Connected.
          </span>
        )}
      </div>
    </div>
  );
}
