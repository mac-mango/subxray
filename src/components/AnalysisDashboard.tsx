'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  RotateCcw,
  Search,
  TrendingUp,
} from 'lucide-react';
import { formatCurrency } from '@/lib/analyzer';
import {
  generateCancelListCsv,
  generateCancelListMarkdown,
  triggerClientDownload,
} from '@/lib/export';
import type {
  AnalysisResult,
  CurrencyCode,
  RawTransaction,
} from '@/lib/types';
import type { DashboardTab } from './KpiStrip';

interface AnalysisDashboardProps {
  result: AnalysisResult;
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  markedToCancel: Set<string>;
  onToggleCancel: (merchantKey: string) => void;
  onResetCancel: () => void;
}

type SubscriptionFilter = 'all' | 'zombies' | 'hikes' | 'marked';
type MerchantFilter = 'all' | 'recurring' | 'one-off';
type MerchantSort = 'spend' | 'count';

function formatDateSpan(start: string, end: string): string {
  if (!start) return '';
  if (!end || start === end) return start;
  return `${start} → ${end}`;
}

function formatTimeGap(hoursApart: number): string {
  if (hoursApart <= 0) return 'Same day';
  if (hoursApart < 24) return `${hoursApart}h apart`;
  const rounded = Math.round(hoursApart);
  return `${rounded}h apart`;
}

interface RawTransactionsTableProps {
  transactions: RawTransaction[];
  currency: CurrencyCode;
  highlightAboveAmount?: number;
}

function RawTransactionsTable({
  transactions,
  currency,
  highlightAboveAmount,
}: RawTransactionsTableProps) {
  const sorted = useMemo(
    () => [...transactions].sort((a, b) => b.date.getTime() - a.date.getTime()),
    [transactions]
  );

  return (
    <div className="border-t border-slate-200 bg-slate-50/90 px-4 py-3.5 sm:px-6">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
          Underlying Raw CSV Transactions ({sorted.length})
        </span>
        <span className="text-[11px] text-slate-500">
          Exact row data parsed in browser memory
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
          <thead className="bg-slate-50">
            <tr>
              <th className="whitespace-nowrap px-3 py-2 text-[11px] font-semibold text-slate-500">
                CSV Row #
              </th>
              <th className="whitespace-nowrap px-3 py-2 text-[11px] font-semibold text-slate-500">
                Raw Date
              </th>
              <th className="px-3 py-2 text-[11px] font-semibold text-slate-500">
                Raw Bank Description
              </th>
              <th className="whitespace-nowrap px-3 py-2 text-right text-[11px] font-semibold text-slate-500">
                Parsed Amount
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sorted.map((tx) => {
              const isHikedRow =
                typeof highlightAboveAmount === 'number' &&
                tx.amount > highlightAboveAmount + 0.01;
              return (
                <tr
                  key={tx.id}
                  className={isHikedRow ? 'bg-amber-50/50' : 'hover:bg-slate-50/60'}
                >
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-slate-500 tabular-nums">
                    #{tx.rowIndex + 1}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700 tabular-nums">
                    {tx.rawDate || tx.dateISO}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-700">
                    {tx.rawDescription}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-medium text-slate-900 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      {isHikedRow && (
                        <span className="rounded border border-amber-200 bg-amber-100/80 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          Higher
                        </span>
                      )}
                      {formatCurrency(tx.amount, currency)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AnalysisDashboard({
  result,
  activeTab,
  onTabChange,
  markedToCancel,
  onToggleCancel,
  onResetCancel,
}: AnalysisDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [subFilter, setSubFilter] = useState<SubscriptionFilter>('all');
  const [merchantFilter, setMerchantFilter] = useState<MerchantFilter>('all');
  const [merchantSort, setMerchantSort] = useState<MerchantSort>('spend');
  const [expandedRows, setExpandedRows] = useState<Set<string>>(() => new Set());

  const { currency, subscriptions, priceHikes, duplicates, merchantGroups } = result;
  const query = searchQuery.trim().toLowerCase();

  function toggleExpand(rowKey: string) {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowKey)) {
        next.delete(rowKey);
      } else {
        next.add(rowKey);
      }
      return next;
    });
  }

  // Filter counts for Subscriptions tab
  const subCounts = useMemo(() => {
    let zombies = 0;
    let hikes = 0;
    let marked = 0;
    for (const sub of subscriptions) {
      if (sub.isZombie) zombies++;
      if (sub.priceHike) hikes++;
      if (markedToCancel.has(sub.merchantKey)) marked++;
    }
    return { all: subscriptions.length, zombies, hikes, marked };
  }, [subscriptions, markedToCancel]);

  const filteredSubscriptions = useMemo(() => {
    return subscriptions.filter((sub) => {
      if (subFilter === 'zombies' && !sub.isZombie) return false;
      if (subFilter === 'hikes' && !sub.priceHike) return false;
      if (subFilter === 'marked' && !markedToCancel.has(sub.merchantKey)) return false;

      if (!query) return true;
      if (sub.merchantName.toLowerCase().includes(query)) return true;
      if (sub.cadence.toLowerCase().includes(query)) return true;
      return sub.transactions.some((t) => t.rawDescription.toLowerCase().includes(query));
    });
  }, [subscriptions, subFilter, markedToCancel, query]);

  const filteredPriceHikes = useMemo(() => {
    return priceHikes.filter((hike) => {
      if (!query) return true;
      if (hike.merchantName.toLowerCase().includes(query)) return true;
      return hike.transactions.some((t) => t.rawDescription.toLowerCase().includes(query));
    });
  }, [priceHikes, query]);

  const filteredDuplicates = useMemo(() => {
    return duplicates.filter((dup) => {
      if (!query) return true;
      if (dup.merchantName.toLowerCase().includes(query)) return true;
      return dup.transactions.some((t) => t.rawDescription.toLowerCase().includes(query));
    });
  }, [duplicates, query]);

  const filteredMerchants = useMemo(() => {
    const filtered = merchantGroups.filter((group) => {
      if (merchantFilter === 'recurring' && !group.isRecurring) return false;
      if (merchantFilter === 'one-off' && group.isRecurring) return false;
      if (!query) return true;
      if (group.merchantName.toLowerCase().includes(query)) return true;
      return group.transactions.some((t) => t.rawDescription.toLowerCase().includes(query));
    });
    return [...filtered].sort((a, b) => {
      if (merchantSort === 'count') {
        if (b.chargeCount !== a.chargeCount) return b.chargeCount - a.chargeCount;
        return b.totalSpend - a.totalSpend;
      }
      if (b.totalSpend !== a.totalSpend) return b.totalSpend - a.totalSpend;
      return b.chargeCount - a.chargeCount;
    });
  }, [merchantGroups, merchantFilter, merchantSort, query]);

  // Savings Simulator math
  const markedSubscriptions = useMemo(
    () => subscriptions.filter((sub) => markedToCancel.has(sub.merchantKey)),
    [subscriptions, markedToCancel]
  );

  const projectedYearlySavings = useMemo(
    () => markedSubscriptions.reduce((sum, sub) => sum + sub.annualizedCost, 0),
    [markedSubscriptions]
  );

  const projectedMonthlySavings = projectedYearlySavings / 12;

  function handleExportMarkdown() {
    if (markedSubscriptions.length === 0) return;
    const content = generateCancelListMarkdown(markedSubscriptions, currency);
    triggerClientDownload('subxray-cancel-list.md', content, 'text/markdown;charset=utf-8');
  }

  function handleExportCsv() {
    if (markedSubscriptions.length === 0) return;
    const content = generateCancelListCsv(markedSubscriptions, currency);
    triggerClientDownload('subxray-cancel-list.csv', content, 'text/csv;charset=utf-8');
  }

  const tabs: { id: DashboardTab; label: string; count: number; alert?: 'amber' | 'rose' }[] = [
    { id: 'subscriptions', label: 'Subscriptions', count: subscriptions.length },
    {
      id: 'price-hikes',
      label: 'Price Hikes',
      count: priceHikes.length,
      alert: priceHikes.length > 0 ? 'amber' : undefined,
    },
    {
      id: 'duplicates',
      label: 'Duplicates',
      count: duplicates.length,
      alert: duplicates.length > 0 ? 'rose' : undefined,
    },
    {
      id: 'merchants',
      label: 'All Grouped Merchants',
      count: merchantGroups.length,
    },
  ];

  return (
    <section className="mt-6" aria-label="Statement audit details">
      {/* Main Table Card */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* Tab Bar */}
        <div
          role="tablist"
          aria-label="Analysis views"
          className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50/70 px-4 pt-3 sm:px-6"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.id)}
                className={`relative -mb-px inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                    tab.alert === 'amber'
                      ? 'bg-amber-100 text-amber-800'
                      : tab.alert === 'rose'
                        ? 'bg-rose-100 text-rose-700'
                        : isActive
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter merchant or raw CSV text..."
              aria-label="Filter merchant or raw CSV text"
              className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
            />
          </div>

          {activeTab === 'subscriptions' && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Subscription filters">
              {(
                [
                  { id: 'all', label: 'All', count: subCounts.all },
                  { id: 'zombies', label: 'Zombies Only', count: subCounts.zombies },
                  { id: 'hikes', label: 'Price Hikes Only', count: subCounts.hikes },
                  { id: 'marked', label: 'Marked to Cancel', count: subCounts.marked },
                ] as const
              ).map((pill) => {
                const isSelected = subFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setSubFilter(pill.id)}
                    aria-pressed={isSelected}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors tabular-nums ${
                      isSelected
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`text-[11px] ${
                        isSelected ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'merchants' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5" role="group" aria-label="Merchant filters">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'recurring', label: 'Subscriptions' },
                    { id: 'one-off', label: 'One-off / Non-recurring' },
                  ] as const
                ).map((pill) => {
                  const isSelected = merchantFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setMerchantFilter(pill.id)}
                      aria-pressed={isSelected}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                        isSelected
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() =>
                  setMerchantSort((prev) => (prev === 'spend' ? 'count' : 'spend'))
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50"
              >
                <ArrowUpDown className="h-3 w-3 text-slate-500" aria-hidden="true" />
                Sort: {merchantSort === 'spend' ? 'Total Spend' : 'Charge Count'}
              </button>
            </div>
          )}
        </div>

        {/* TAB 1: SUBSCRIPTIONS */}
        {activeTab === 'subscriptions' && (
          <div role="tabpanel" aria-label="Subscriptions">
            {filteredSubscriptions.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-900">
                  No subscriptions match the current filter.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Try clearing your search or switching back to All subscriptions.
                </p>
              </div>
            ) : (
              <div>
                <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_120px_130px_148px] items-center gap-4 border-b border-slate-200 bg-slate-50/70 px-6 py-2.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase lg:grid">
                  <div>Merchant</div>
                  <div>Cadence &amp; Signals</div>
                  <div className="text-right">Latest Charge</div>
                  <div className="text-right">Annualized</div>
                  <div className="text-right">Simulator</div>
                </div>

                <ul className="divide-y divide-slate-200">
                  {filteredSubscriptions.map((sub) => {
                    const rowKey = `sub:${sub.merchantKey}`;
                    const isExpanded = expandedRows.has(rowKey);
                    const isMarked = markedToCancel.has(sub.merchantKey);

                    return (
                      <li
                        key={sub.merchantKey}
                        className={isMarked ? 'bg-rose-50/35 transition-colors' : 'bg-white'}
                      >
                        <div className="grid grid-cols-1 items-center gap-3 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_120px_130px_148px] lg:gap-4">
                          {/* Merchant + Expand */}
                          <div className="flex min-w-0 items-start gap-2.5">
                            <button
                              type="button"
                              onClick={() => toggleExpand(rowKey)}
                              aria-expanded={isExpanded}
                              aria-label={`${isExpanded ? 'Collapse' : 'Expand'} raw transactions for ${sub.merchantName}`}
                              className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-transparent text-slate-400 transition-colors hover:border-slate-200 hover:bg-slate-100 hover:text-slate-700"
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </button>

                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => toggleExpand(rowKey)}
                                className="flex flex-wrap items-center gap-2 text-left"
                              >
                                <span
                                  className={`truncate text-sm font-semibold ${
                                    isMarked
                                      ? 'text-slate-500 line-through decoration-rose-400'
                                      : 'text-slate-900'
                                  }`}
                                >
                                  {sub.merchantName}
                                </span>
                                {isMarked && (
                                  <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-800">
                                    Cancel Planned
                                  </span>
                                )}
                              </button>
                              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                                {sub.chargeCount} {sub.chargeCount === 1 ? 'charge' : 'charges'} ·{' '}
                                {formatDateSpan(sub.firstDateISO, sub.lastDateISO)}
                              </p>
                            </div>
                          </div>

                          {/* Cadence & Signal Badges */}
                          <div className="flex flex-wrap items-center gap-1.5 pl-8 lg:pl-0">
                            <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              {sub.cadence}
                            </span>

                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                                sub.confidence === 'Confirmed'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              {sub.confidence}
                            </span>

                            {sub.isZombie && (
                              <span
                                title="Recurring charge under 25 billed 4+ times"
                                className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
                              >
                                Zombie
                              </span>
                            )}

                            {sub.priceHike && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 tabular-nums">
                                <TrendingUp className="h-3 w-3 text-amber-700" aria-hidden="true" />
                                {formatCurrency(sub.priceHike.previousAmount, currency)} →{' '}
                                {formatCurrency(sub.priceHike.latestAmount, currency)} (+
                                {sub.priceHike.percentIncrease.toFixed(1)}%)
                              </span>
                            )}
                          </div>

                          {/* Latest Charge */}
                          <div className="flex items-baseline justify-between pl-8 lg:block lg:pl-0 lg:text-right">
                            <span className="text-xs text-slate-500 lg:hidden">Latest Charge</span>
                            <div>
                              <div className="text-sm font-semibold text-slate-900 tabular-nums">
                                {formatCurrency(sub.latestAmount, currency)}
                              </div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                avg {formatCurrency(sub.averageAmount, currency)}
                              </div>
                            </div>
                          </div>

                          {/* Annualized Cost */}
                          <div className="flex items-baseline justify-between pl-8 lg:block lg:pl-0 lg:text-right">
                            <span className="text-xs text-slate-500 lg:hidden">Annualized Cost</span>
                            <div>
                              <div className="text-sm font-semibold text-slate-900 tabular-nums">
                                {formatCurrency(sub.annualizedCost, currency)}
                                <span className="text-xs font-normal text-slate-500">/yr</span>
                              </div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {formatCurrency(sub.monthlyEquivalent, currency)}/mo
                              </div>
                            </div>
                          </div>

                          {/* Keep vs Mark to Cancel Button */}
                          <div className="flex justify-end pl-8 lg:pl-0">
                            <button
                              type="button"
                              onClick={() => onToggleCancel(sub.merchantKey)}
                              aria-pressed={isMarked}
                              className={`inline-flex min-w-[126px] items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                                isMarked
                                  ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
                                  : 'border-slate-300 bg-white text-slate-800 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800'
                              }`}
                            >
                              {isMarked ? (
                                <>
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  Keep
                                </>
                              ) : (
                                'Mark to Cancel'
                              )}
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <RawTransactionsTable
                            transactions={sub.transactions}
                            currency={currency}
                            highlightAboveAmount={sub.priceHike?.previousAmount}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PRICE HIKES */}
        {activeTab === 'price-hikes' && (
          <div role="tabpanel" aria-label="Price Hikes">
            {filteredPriceHikes.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-900">
                  {priceHikes.length === 0
                    ? 'No silent price hikes detected.'
                    : 'No price hikes match your search.'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {priceHikes.length === 0
                    ? 'Every recurring subscription stayed at or below its baseline price.'
                    : 'Try clearing the search box to inspect all detected hikes.'}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {filteredPriceHikes.map((hike) => {
                  const rowKey = `hike:${hike.merchantKey}`;
                  const isExpanded = expandedRows.has(rowKey);
                  const isMarked = markedToCancel.has(hike.merchantKey);

                  return (
                    <li
                      key={hike.merchantKey}
                      className={isMarked ? 'bg-rose-50/35' : 'bg-white'}
                    >
                      <div className="flex flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => toggleExpand(rowKey)}
                            aria-expanded={isExpanded}
                            aria-label={`${isExpanded ? 'Collapse' : 'Expand'} raw timeline for ${hike.merchantName}`}
                            className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => toggleExpand(rowKey)}
                                className="text-sm font-semibold text-slate-900 hover:underline"
                              >
                                {hike.merchantName}
                              </button>
                              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                {hike.cadence}
                              </span>
                              <span className="text-xs text-slate-500 tabular-nums">
                                First hike: {hike.firstHikeDateISO}
                              </span>
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 tabular-nums">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                                {formatCurrency(hike.previousAmount, currency)} →{' '}
                                {formatCurrency(hike.latestAmount, currency)}
                              </span>
                              <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 tabular-nums">
                                +{hike.percentIncrease.toFixed(1)}% (+
                                {formatCurrency(hike.deltaAmount, currency)}/bill)
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-4 pl-8 lg:justify-end lg:pl-0">
                          <div className="lg:text-right">
                            <div className="text-[11px] font-medium text-slate-500">
                              Annualized Extra Cost
                            </div>
                            <div className="text-sm font-semibold text-amber-800 tabular-nums">
                              +{formatCurrency(hike.annualizedExtraCost, currency)} / yr
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onToggleCancel(hike.merchantKey)}
                            aria-pressed={isMarked}
                            className={`inline-flex min-w-[126px] items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                              isMarked
                                ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
                                : 'border-slate-300 bg-white text-slate-800 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800'
                            }`}
                          >
                            {isMarked ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Keep
                              </>
                            ) : (
                              'Mark to Cancel'
                            )}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <RawTransactionsTable
                          transactions={hike.transactions}
                          currency={currency}
                          highlightAboveAmount={hike.previousAmount}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* TAB 3: DUPLICATES */}
        {activeTab === 'duplicates' && (
          <div role="tabpanel" aria-label="Duplicates">
            {filteredDuplicates.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-900">
                  {duplicates.length === 0
                    ? 'No duplicate charges detected within 48 hours.'
                    : 'No duplicate charges match your search.'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {duplicates.length === 0
                    ? 'We checked all outgoing transactions for identical amounts to the same merchant within 48 hours.'
                    : 'Try clearing your search filter.'}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {filteredDuplicates.map((dup) => {
                  const rowKey = `dup:${dup.id}`;
                  const isExpanded = expandedRows.has(rowKey);

                  return (
                    <li key={dup.id} className="bg-white">
                      <div className="flex flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => toggleExpand(rowKey)}
                            aria-expanded={isExpanded}
                            aria-label={`${isExpanded ? 'Collapse' : 'Expand'} duplicate rows for ${dup.merchantName}`}
                            className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => toggleExpand(rowKey)}
                                className="text-sm font-semibold text-slate-900 hover:underline"
                              >
                                {dup.merchantName}
                              </button>
                              <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums">
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                {dup.transactions.length} identical charges
                              </span>
                              <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 tabular-nums">
                                {formatTimeGap(dup.hoursApart)}
                              </span>
                            </div>

                            <p className="mt-1 text-xs text-slate-500 tabular-nums">
                              Identical charge amount:{' '}
                              <span className="font-semibold text-slate-800">
                                {formatCurrency(dup.amount, currency)}
                              </span>{' '}
                              each · Dates:{' '}
                              {dup.transactions.map((t) => t.dateISO).join(', ')}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-4 pl-8 lg:justify-end lg:pl-0">
                          <div className="lg:text-right">
                            <div className="text-[11px] font-medium text-slate-500">
                              Potential Refund / Excess
                            </div>
                            <div className="text-sm font-semibold text-rose-700 tabular-nums">
                              {formatCurrency(dup.excessAmount, currency)}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleExpand(rowKey)}
                            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                          >
                            {isExpanded ? 'Hide Raw Rows' : 'Inspect Raw Rows'}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <RawTransactionsTable
                          transactions={dup.transactions}
                          currency={currency}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* TAB 4: ALL GROUPED MERCHANTS */}
        {activeTab === 'merchants' && (
          <div role="tabpanel" aria-label="All Grouped Merchants">
            {filteredMerchants.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-900">
                  No grouped merchants match the current filter.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Try clearing your search or selecting All merchants.
                </p>
              </div>
            ) : (
              <div>
                <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_90px_120px_130px] items-center gap-4 border-b border-slate-200 bg-slate-50/70 px-6 py-2.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase lg:grid">
                  <div>Normalized Merchant</div>
                  <div>Classification</div>
                  <div className="text-right">Charges</div>
                  <div className="text-right">Avg Charge</div>
                  <div className="text-right">Total Spend</div>
                </div>

                <ul className="divide-y divide-slate-200">
                  {filteredMerchants.map((group) => {
                    const rowKey = `merchant:${group.merchantKey}`;
                    const isExpanded = expandedRows.has(rowKey);

                    return (
                      <li key={group.merchantKey} className="bg-white">
                        <div className="grid grid-cols-1 items-center gap-3 px-4 py-3.5 sm:px-6 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_90px_120px_130px] lg:gap-4">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <button
                              type="button"
                              onClick={() => toggleExpand(rowKey)}
                              aria-expanded={isExpanded}
                              aria-label={`${isExpanded ? 'Collapse' : 'Expand'} raw rows for ${group.merchantName}`}
                              className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </button>

                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => toggleExpand(rowKey)}
                                className="truncate text-left text-sm font-semibold text-slate-900 hover:underline"
                              >
                                {group.merchantName}
                              </button>
                              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                                {formatDateSpan(group.firstDateISO, group.lastDateISO)}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pl-8 lg:pl-0">
                            {group.isRecurring ? (
                              <span className="inline-flex items-center rounded-md border border-slate-300 bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-white">
                                Subscription{group.cadence ? ` · ${group.cadence}` : ''}
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                One-off / Non-recurring
                              </span>
                            )}

                            {group.hasPriceHike && (
                              <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                Price Hike
                              </span>
                            )}

                            {group.hasDuplicate && (
                              <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                                Duplicate
                              </span>
                            )}

                            {group.isZombie && (
                              <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                                Zombie
                              </span>
                            )}
                          </div>

                          <div className="flex items-baseline justify-between pl-8 lg:block lg:pl-0 lg:text-right">
                            <span className="text-xs text-slate-500 lg:hidden">Charges</span>
                            <span className="text-sm font-medium text-slate-700 tabular-nums">
                              {group.chargeCount}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between pl-8 lg:block lg:pl-0 lg:text-right">
                            <span className="text-xs text-slate-500 lg:hidden">Avg Charge</span>
                            <span className="text-sm text-slate-700 tabular-nums">
                              {formatCurrency(group.averageAmount, currency)}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between pl-8 lg:block lg:pl-0 lg:text-right">
                            <span className="text-xs text-slate-500 lg:hidden">Total Spend</span>
                            <span className="text-sm font-semibold text-slate-900 tabular-nums">
                              {formatCurrency(group.totalSpend, currency)}
                            </span>
                          </div>
                        </div>

                        {isExpanded && (
                          <RawTransactionsTable
                            transactions={group.transactions}
                            currency={currency}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sticky Savings Simulator Bar */}
      {subscriptions.length > 0 && (
        <div
          aria-live="polite"
          className={`sticky bottom-4 z-20 mt-6 rounded-xl border px-5 py-4 shadow-lg transition-colors ${
            markedSubscriptions.length > 0
              ? 'border-slate-800 bg-slate-900 text-white'
              : 'border-slate-200 bg-white/95 text-slate-900 backdrop-blur-sm'
          }`}
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
              <div>
                <span
                  className={`block text-[11px] font-semibold tracking-wide uppercase ${
                    markedSubscriptions.length > 0 ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Projected Yearly Savings
                </span>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span
                    className={`text-2xl font-semibold tracking-tight tabular-nums ${
                      markedSubscriptions.length > 0 ? 'text-emerald-400' : 'text-slate-900'
                    }`}
                  >
                    {formatCurrency(projectedYearlySavings, currency)}
                  </span>
                  <span
                    className={`text-xs font-medium tabular-nums ${
                      markedSubscriptions.length > 0 ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    / yr ({formatCurrency(projectedMonthlySavings, currency)} / mo)
                  </span>
                </div>
              </div>

              <div
                className={`text-xs ${
                  markedSubscriptions.length > 0 ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                {markedSubscriptions.length > 0 ? (
                  <span className="tabular-nums">
                    <strong className="font-semibold text-white">
                      {markedSubscriptions.length}
                    </strong>{' '}
                    {markedSubscriptions.length === 1 ? 'subscription' : 'subscriptions'} marked to
                    cancel
                  </span>
                ) : (
                  <span>
                    Click <strong className="font-semibold text-slate-800">Mark to Cancel</strong> on
                    any subscription to simulate yearly savings and export your cancel checklist.
                  </span>
                )}
              </div>
            </div>

            {markedSubscriptions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export Cancel List (.md)
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export Cancel List (.csv)
                </button>
                <button
                  type="button"
                  onClick={onResetCancel}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
