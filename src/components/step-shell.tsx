"use client";

import { ReactNode } from "react";

interface StepShellProps {
  title: string;
  subtitle?: string;
  /** alias for subtitle */
  description?: string;
  meta?: ReactNode;
  children: ReactNode;
}

export function StepShell({
  title,
  subtitle,
  description,
  meta,
  children,
}: StepShellProps) {
  const sub = subtitle || description;
  return (
    <div className="animate-in fade-in duration-200">
      <header className="flex flex-col md:flex-row md:items-start justify-between gap-3 mb-6">
        <div>
          <h2 className="text-[24px] font-bold text-text tracking-tight">
            {title}
          </h2>
          {sub && (
            <p className="text-[13.5px] text-text-soft mt-1.5 leading-relaxed">
              {sub}
            </p>
          )}
        </div>
        {meta && <div className="shrink-0 self-start md:self-end">{meta}</div>}
      </header>
      {children}
    </div>
  );
}
