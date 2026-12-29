"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  rightSlot?: React.ReactNode;
};

export default function PageHeader({
  title,
  subtitle,
  backHref,
  backLabel = "Back",
  rightSlot,
}: PageHeaderProps) {
  return (
    <header className="mb-8 flex items-start justify-between gap-4">
      <div>
        {backHref && (
          <Link
            href={backHref}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-hf-secondary whitespace-nowrap shrink-0 hover:text-hf-text"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </Link>
        )}

        <div className="flex items-center gap-2">
          <h1 className="text-3xl font-bold tracking-tight text-hf-text">
            {title}
          </h1>
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-full bg-hf-primary"
          />
        </div>

        {subtitle && (
          <p className="mt-1 text-sm text-hf-secondary">{subtitle}</p>
        )}
      </div>

      {rightSlot && (
        <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>
      )}
    </header>
  );
}