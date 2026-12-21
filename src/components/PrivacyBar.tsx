'use client';

import React from 'react';
import {
  FileSpreadsheet,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  CURRENCIES,
  type AnalysisResult,
  type CurrencyCode,
} from '@/lib/types';

interface PrivacyBarProps {
  fileName: string | null;
  result: AnalysisResult | null;
  currency: CurrencyCode;
  onCurrencyChange: (currency: CurrencyCode) => void;
  onOpenMapping: () => void;
  onClearData: () => void;
}

const CURRENCY_ORDER: CurrencyCode[] = ['USD', 'GBP', 'EUR', 'INR'];

function formatDateRange(start: string | null, end: string | null): string | null {
  if (!start || !end) return null;
  if (start === end) return start;
  return `${start} – ${end}`;
}

export function PrivacyBar({
  fileName,
  result,
  currency,
  onCurrencyChange,
  onOpenMapping,
  onClearData,
}: PrivacyBarProps) {
  const hasData = Boolean(result && fileName);
  const dateRange = result
    ? formatDateRange(result.metadata.dateRangeStart, result.metadata.dateRangeEnd)
    : null;

  return (
    <header className="relative z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm sm:sticky sm:top-0">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700"
            aria-hidden="true"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
          </span>
          <p className="text-xs font-medium text-slate-700 sm:text-[13px]">
            100% Browser-Local • Zero Uploads • Works Offline — Open DevTools Network tab to verify zero data leaves your device.
          </p>
        </div>

        {hasData && result && (
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700">
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
              <span className="max-w-[180px] truncate font-medium text-slate-900" title={fileName ?? undefined}>
                {fileName}
              </span>
              {dateRange && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    |
                  </span>
                  <span className="hidden text-slate-600 tabular-nums md:inline">
                    {dateRange}
                  </span>
                </>
              )}
              <span className="text-slate-300" aria-hidden="true">
                |
              </span>
              <span className="text-slate-600 tabular-nums">
                {result.metadata.parsedTransactionCount.toLocaleString()} rows
              </span>
            </div>

            <div
              className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5"
              role="group"
              aria-label="Currency selector"
            >
              {CURRENCY_ORDER.map((code) => {
                const cfg = CURRENCIES[code];
                const isActive = currency === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onCurrencyChange(code)}
                    aria-pressed={isActive}
                    title={cfg.label}
                    className={`rounded px-2 py-1 text-xs font-medium transition-colors tabular-nums ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cfg.symbol} {cfg.code}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onOpenMapping}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Map Columns
            </button>

            <button
              type="button"
              onClick={onClearData}
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:border-rose-300 hover:bg-rose-100 hover:text-rose-800"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Data
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
