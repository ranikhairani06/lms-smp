"use client";

import { useMemo } from "react";
import { extractPlainText, sanitizeMaterialHtml } from "@/lib/richText";

export function RichTextContent({
  content,
  fallback = "",
  className = "",
}: {
  content: string | null | undefined;
  fallback?: string;
  className?: string;
}) {
  const hasContent = Boolean(extractPlainText(content));
  const sanitized = useMemo(
    () => (hasContent ? sanitizeMaterialHtml(content) : ""),
    [content, hasContent],
  );

  if (!hasContent) {
    return fallback ? <p>{fallback}</p> : null;
  }

  return (
    <div
      className={`rich-text-content ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: sanitized }}
    />
  );
}
