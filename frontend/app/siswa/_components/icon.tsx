"use client";

import { Icon } from "@iconify/react";
import { icons } from "@iconify-json/solar";

export function Solar({
  name,
  size = 24,
  className = "",
  variant = "linear",
}: {
  name: string;
  size?: number;
  className?: string;
  variant?: "linear" | "bold" | "bold-duotone" | "line-duotone";
}) {
  const key = `${name}-${variant}` as keyof typeof icons.icons;
  const data = icons.icons[key];
  const viewWidth = icons.width ?? 24;
  const viewHeight = icons.height ?? 24;

  return (
    <Icon
      icon={data ? { width: viewWidth, height: viewHeight, ...data } : { width: viewWidth, height: viewHeight, body: "" }}
      width={size}
      height={size}
      aria-hidden="true"
      className={["es-icon", className].filter(Boolean).join(" ")}
    />
  );
}
