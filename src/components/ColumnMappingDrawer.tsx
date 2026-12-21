'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  CURRENCIES,
  type AmountMode,
  type ColumnMapping,
  type CsvParseMetadata,
  type CurrencyCode,
  type SpendSignConvention,
} from '@/lib/types';

interface ColumnMappingDrawerProps {
  isOpen: boolean;
  metadata: CsvParseMetadata;
  currentMapping: ColumnMapping;
  currentCurrency: CurrencyCode;
  onClose: () => void;
  onApply: (mapping: ColumnMapping, currency: CurrencyCode) => void;
  onReset: () => void;
}

const CURRENCY_ORDER: CurrencyCode[] = ['USD', 'GBP', 'EUR', 'INR'];

function formatDelimiterLabel(delimiter: string): string {
  switch (delimiter) {
    case ',':
      return 'Comma (,)';
    case ';':
      return 'Semicolon (;)';
    case '\t':
      return 'Tab (\\t)';
    case '|':
      return 'Pipe (|)';
    default:
      return delimiter || 'Comma (,)';
  }
}

function getColumnLetter(index: number): string {
  let n = index;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

function formatRowSnippet(row: string[]): string {
  const nonEmpty = row.map((c) => c.trim()).filter(Boolean).slice(0, 4);
  if (nonEmpty.length === 0) return '(empty row)';
  const joined = nonEmpty.join(' | ');
  return joined.length > 72 ? `${joined.slice(0, 69)}...` : joined;
}

interface DrawerContentProps {
  metadata: CsvParseMetadata;
  currentMapping: ColumnMapping;
  currentCurrency: CurrencyCode;
  onClose: () => void;
  onApply: (mapping: ColumnMapping, currency: CurrencyCode) => void;
  onReset: () => void;
}

function ColumnMappingDrawerContent({
  metadata,
  currentMapping,
  currentCurrency,
  onClose,
  onApply,
  onReset,
}: DrawerContentProps) {
  const [draft, setDraft] = useState<ColumnMapping>(() => ({ ...currentMapping }));
  const [currency, setCurrency] = useState<CurrencyCode>(currentCurrency);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const rawGrid = metadata.rawGridPreview;
  const maxHeaderRowIndex = Math.max(0, Math.min(14, rawGrid.length - 1));

  const activeHeaders = useMemo(() => {
    const selectedRow = rawGrid[draft.headerRowIndex];
    if (selectedRow && selectedRow.length > 0) {
      return selectedRow;
    }
    return metadata.headers;
  }, [rawGrid, draft.headerRowIndex, metadata.headers]);

  const columnCount = useMemo(() => {
    let maxCols = activeHeaders.length;
    const sampleRows = rawGrid.slice(draft.headerRowIndex + 1, draft.headerRowIndex + 6);
    for (const row of sampleRows) {
      if (row.length > maxCols) maxCols = row.length;
    }
    return Math.max(maxCols, 1);
  }, [activeHeaders, rawGrid, draft.headerRowIndex]);

  const previewRows = useMemo(() => {
    return rawGrid.slice(draft.headerRowIndex + 1, draft.headerRowIndex + 6);
  }, [rawGrid, draft.headerRowIndex]);

  const columnOptions = useMemo(() => {
    return Array.from({ length: columnCount }, (_, idx) => {
      const headerLabel = (activeHeaders[idx] ?? '').trim();
      const colLetter = getColumnLetter(idx);
      return {
        index: idx,
        label: headerLabel ? `Col ${colLetter}: ${headerLabel}` : `Col ${colLetter} (Column ${idx + 1})`,
        shortLabel: headerLabel || `Col ${colLetter}`,
      };
    });
  }, [columnCount, activeHeaders]);

  function getColumnRoleBadge(colIdx: number): { label: string; className: string } | null {
    if (colIdx === draft.dateCol) {
      return { label: 'Date', className: 'bg-sky-50 text-sky-800 border-sky-200' };
    }
    if (colIdx === draft.descriptionCol) {
      return { label: 'Merchant', className: 'bg-slate-100 text-slate-800 border-slate-300' };
    }
    if (draft.amountMode === 'single' && colIdx === draft.amountCol) {
      return { label: 'Amount', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    }
    if (draft.amountMode === 'split' && colIdx === draft.debitCol) {
      return { label: 'Debit', className: 'bg-rose-50 text-rose-800 border-rose-200' };
    }
    if (draft.amountMode === 'split' && colIdx === draft.creditCol) {
      return { label: 'Credit', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    }
    return null;
  }

  function handleAmountModeChange(mode: AmountMode) {
    setDraft((prev) => ({
      ...prev,
      amountMode: mode,
      amountCol: mode === 'single' ? (prev.amountCol ?? prev.debitCol ?? 0) : prev.amountCol,
      debitCol: mode === 'split' ? (prev.debitCol ?? prev.amountCol ?? 0) : prev.debitCol,
      creditCol: mode === 'split' ? prev.creditCol : prev.creditCol,
    }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onApply(draft, currency);
    onClose();
  }

  function handleResetClick() {
    onReset();
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="column-mapping-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over Panel */}
      <form
        onSubmit={handleSubmit}
        className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="column-mapping-title" className="text-base font-semibold text-slate-900">
                CSV Column Mapping
              </h2>
              <p className="text-xs text-slate-500">
                Override auto-detected headers, columns, sign convention, or currency locally.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close column mapping drawer"
            className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Detection Metadata Summary */}
          <div className="grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <div>
              <span className="block text-slate-500">Detected Delimiter</span>
              <span className="mt-0.5 block font-semibold text-slate-900">
                {formatDelimiterLabel(metadata.delimiter)}
              </span>
            </div>
            <div>
              <span className="block text-slate-500">Banner Rows Skipped</span>
              <span className="mt-0.5 block font-semibold text-slate-900 tabular-nums">
                {metadata.skippedBannerRows} {metadata.skippedBannerRows === 1 ? 'row' : 'rows'}
              </span>
            </div>
            <div>
              <span className="block text-slate-500">Total Raw Rows</span>
              <span className="mt-0.5 block font-semibold text-slate-900 tabular-nums">
                {metadata.totalRawRows.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Header Row Selector */}
          <div>
            <label
              htmlFor="mapping-header-row"
              className="block text-xs font-semibold text-slate-700"
            >
              Header Row (rows above are treated as bank banner metadata)
            </label>
            <select
              id="mapping-header-row"
              value={draft.headerRowIndex}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  headerRowIndex: Number(e.target.value),
                }))
              }
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs focus:border-slate-900 focus:outline-none tabular-nums"
            >
              {Array.from({ length: maxHeaderRowIndex + 1 }, (_, idx) => (
                <option key={idx} value={idx}>
                  Row {idx + 1}: {formatRowSnippet(rawGrid[idx] ?? [])}
                </option>
              ))}
            </select>
          </div>

          {/* Date + Description Columns */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mapping-date-col"
                className="block text-xs font-semibold text-slate-700"
              >
                Date Column
              </label>
              <select
                id="mapping-date-col"
                value={draft.dateCol}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, dateCol: Number(e.target.value) }))
                }
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs focus:border-slate-900 focus:outline-none"
              >
                {columnOptions.map((col) => (
                  <option key={col.index} value={col.index}>
                    {col.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="mapping-desc-col"
                className="block text-xs font-semibold text-slate-700"
              >
                Description / Merchant Column
              </label>
              <select
                id="mapping-desc-col"
                value={draft.descriptionCol}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, descriptionCol: Number(e.target.value) }))
                }
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs focus:border-slate-900 focus:outline-none"
              >
                {columnOptions.map((col) => (
                  <option key={col.index} value={col.index}>
                    {col.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Amount Mode Toggle */}
          <div>
            <span className="block text-xs font-semibold text-slate-700">
              Amount Format
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => handleAmountModeChange('single')}
                aria-pressed={draft.amountMode === 'single'}
                className={`rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                  draft.amountMode === 'single'
                    ? 'bg-white text-slate-900 shadow-2xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Single Signed Column
              </button>
              <button
                type="button"
                onClick={() => handleAmountModeChange('split')}
                aria-pressed={draft.amountMode === 'split'}
                className={`rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                  draft.amountMode === 'split'
                    ? 'bg-white text-slate-900 shadow-2xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Split Debit / Credit Columns
              </button>
            </div>
          </div>

          {/* Amount Column(s) */}
          {draft.amountMode === 'single' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="mapping-amount-col"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Amount Column
                </label>
                <select
                  id="mapping-amount-col"
                  value={draft.amountCol ?? 0}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, amountCol: Number(e.target.value) }))
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs focus:border-slate-900 focus:outline-none"
                >
                  {columnOptions.map((col) => (
                    <option key={col.index} value={col.index}>
                      {col.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="mapping-spend-sign"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Spend Sign Convention
                </label>
                <select
                  id="mapping-spend-sign"
                  value={draft.spendSign}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      spendSign: e.target.value as SpendSignConvention,
                    }))
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs focus:border-slate-900 focus:outline-none"
                >
                  <option value="auto">
                    Auto-detect (currently:{' '}
                    {metadata.detectedSpendSign === 'negative-is-spend'
                      ? 'Negative = Spend'
                      : 'Positive = Spend'}
                    )
                  </option>
                  <option value="negative-is-spend">Negative = Spend (e.g. -15.49)</option>
                  <option value="positive-is-spend">Positive = Spend (e.g. 15.49)</option>
                </select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="mapping-debit-col"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Debit / Spend Column
                </label>
                <select
                  id="mapping-debit-col"
                  value={draft.debitCol ?? 0}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, debitCol: Number(e.target.value) }))
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs focus:border-slate-900 focus:outline-none"
                >
                  {columnOptions.map((col) => (
                    <option key={col.index} value={col.index}>
                      {col.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="mapping-credit-col"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Credit / Income Column (optional)
                </label>
                <select
                  id="mapping-credit-col"
                  value={draft.creditCol ?? -1}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setDraft((prev) => ({ ...prev, creditCol: val < 0 ? null : val }));
                  }}
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs focus:border-slate-900 focus:outline-none"
                >
                  <option value={-1}>None</option>
                  {columnOptions.map((col) => (
                    <option key={col.index} value={col.index}>
                      {col.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Currency Selector */}
          <div>
            <label
              htmlFor="mapping-currency"
              className="block text-xs font-semibold text-slate-700"
            >
              Statement Currency
            </label>
            <select
              id="mapping-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs focus:border-slate-900 focus:outline-none sm:w-64"
            >
              {CURRENCY_ORDER.map((code) => (
                <option key={code} value={code}>
                  {CURRENCIES[code].code} {CURRENCIES[code].symbol} — {CURRENCIES[code].label}
                </option>
              ))}
            </select>
          </div>

          {/* Live 5-Row Preview Table */}
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700">
                Live 5-Row Data Preview
              </h3>
              <span className="text-[11px] text-slate-500 tabular-nums">
                Showing rows {draft.headerRowIndex + 2}–
                {draft.headerRowIndex + 1 + previewRows.length}
              </span>
            </div>

            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="whitespace-nowrap px-2.5 py-2 text-[11px] font-medium text-slate-500">
                      #
                    </th>
                    {columnOptions.map((col) => {
                      const badge = getColumnRoleBadge(col.index);
                      return (
                        <th
                          key={col.index}
                          className={`whitespace-nowrap px-3 py-2 font-medium ${
                            badge ? 'bg-slate-100/80 text-slate-900' : 'text-slate-600'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span>{col.shortLabel}</span>
                            {badge && (
                              <span
                                className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {previewRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={columnOptions.length + 1}
                        className="px-3 py-4 text-center text-xs text-slate-500"
                      >
                        No data rows found below the selected header row.
                      </td>
                    </tr>
                  ) : (
                    previewRows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        <td className="whitespace-nowrap px-2.5 py-2 font-mono text-[11px] text-slate-400 tabular-nums">
                          {draft.headerRowIndex + rIdx + 2}
                        </td>
                        {columnOptions.map((col) => {
                          const badge = getColumnRoleBadge(col.index);
                          return (
                            <td
                              key={col.index}
                              className={`max-w-[200px] truncate px-3 py-2 font-mono text-[11px] tabular-nums ${
                                badge
                                  ? 'bg-slate-50/70 font-medium text-slate-900'
                                  : 'text-slate-500'
                              }`}
                              title={row[col.index] ?? ''}
                            >
                              {(row[col.index] ?? '').trim() || '—'}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={handleResetClick}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            Reset to Auto-Detect
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              Apply Mapping
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function ColumnMappingDrawer(props: ColumnMappingDrawerProps) {
  if (!props.isOpen) return null;
  return <ColumnMappingDrawerContent {...props} />;
}
