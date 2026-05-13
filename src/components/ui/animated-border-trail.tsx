"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

interface AnimatedTrailProps extends React.HTMLAttributes<HTMLDivElement> {
  duration?: string;
  contentClassName?: string;
  trailColor?: string;
  trailSize?: "sm" | "md" | "lg";
  /** Padding (px) of the visible border ring. Default 2. */
  borderWidth?: number;
}

// Trail wedge as a percentage of the perimeter the colored arc occupies.
const sizes = { sm: 8, md: 18, lg: 30 };

export default function AnimatedBorderTrail({
  children,
  className,
  duration = "4s",
  trailColor = "#00c307",
  trailSize = "md",
  contentClassName,
  borderWidth = 2,
  style,
  ...props
}: AnimatedTrailProps) {
  // Use an oversized rotating square (200% × 200%) sitting inside the rounded
  // wrapper. `overflow: hidden` clips it to the rounded shape, so the conic
  // gradient appears to sweep AROUND the perimeter (not from the center).
  const arc = sizes[trailSize];
  return (
    <div
      {...props}
      className={cn("relative h-fit w-full overflow-hidden rounded-2xl bg-transparent isolate", className)}
      style={{ padding: borderWidth, ...style }}
    >
      <style>
        {`
          @keyframes border-trail-spin {
            to { transform: translate(-50%, -50%) rotate(360deg); }
          }
        `}
      </style>
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 -z-0"
        style={{
          width: "250%",
          height: "250%",
          transform: "translate(-50%, -50%) rotate(0deg)",
          animation: `border-trail-spin ${duration} linear infinite`,
          background: `conic-gradient(from 0deg, transparent 0% ${100 - arc}%, ${trailColor} ${100 - arc / 2}%, transparent 100%)`,
        }}
      />
      <div
        className={cn(
          "relative z-[1] h-full w-full overflow-hidden rounded-[inherit] bg-white",
          contentClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
