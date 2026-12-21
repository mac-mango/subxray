'use client';

import React from 'react';
import {
  AlertTriangle,
  Copy,
  CreditCard,
  Repeat,
} from 'lucide-react';
import { formatCurrency } from '@/lib/analyzer';
import type { AnalysisSummary, CurrencyCode } from '@/lib/types';

export type DashboardTab = 'subscriptions' | 'price-hikes' | 'duplicates' | 'merchants';

interface KpiStripProps {
  summary: AnalysisSummary;
  currency: CurrencyCode;
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
}

export function KpiStrip({
  summary,
  currency,
  activeTab,
  onSelectTab,
}: KpiStripProps) {
  const hasHikes = summary.priceHikeCount > 0;
  const hasDuplicates = summary.duplicateGroupCount > 0;

  return (
    <section aria-label="Statement audit summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {/* KPI 1: Est. Annual Subscription Burn */}
      <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            Est. Annual Subscription Burn
          </span>
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600">
            <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>

        <div className="mt-3">
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatCurrency(summary.estimatedAnnualBurn, currency)}
            </span>
            <span className="text-xs font-medium text-slate-500">/ yr</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            <span className="font-medium text-slate-800">
              {formatCurrency(summary.estimatedMonthlyBurn, currency)}
            </span>{' '}
            / mo equivalent
          </p>
        </div>
      </div>

      {/* KPI 2: Active Recurring Subscriptions */}
      <button
        type="button"
        onClick={() => onSelectTab('subscriptions')}
        className={`group flex flex-col justify-between rounded-xl border bg-white p-5 text-left transition-colors ${
          activeTab === 'subscriptions'
            ? 'border-slate-900 ring-1 ring-slate-900/10'
            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
        }`}
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500 group-hover:text-slate-700">
            Active Recurring Subscriptions
          </span>
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600">
            <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>

        <div className="mt-3">
          <div className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {summary.activeSubscriptionCount}
          </div>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {summary.confirmedSubscriptionCount} confirmed · {summary.likelySubscriptionCount} likely ·{' '}
            <span className={summary.zombieSubscriptionCount > 0 ? 'font-medium text-amber-700' : ''}>
              {summary.zombieSubscriptionCount} zombie
            </span>
          </p>
        </div>
      </button>

      {/* KPI 3: Silent Price Hikes Found */}
      <button
        type="button"
        onClick={() => onSelectTab('price-hikes')}
        className={`group flex flex-col justify-between rounded-xl border p-5 text-left transition-colors ${
          hasHikes
            ? activeTab === 'price-hikes'
              ? 'border-amber-500 bg-amber-50/40 ring-1 ring-amber-400/30'
              : 'border-amber-300 bg-white hover:border-amber-400 hover:bg-amber-50/30'
            : activeTab === 'price-hikes'
              ? 'border-slate-900 bg-white ring-1 ring-slate-900/10'
              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
        }`}
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            Silent Price Hikes Found
          </span>
          {hasHikes ? (
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
              <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
              Hike Alert
            </span>
          ) : (
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-500">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}
        </div>

        <div className="mt-3">
          <div
            className={`text-2xl font-semibold tracking-tight tabular-nums ${
              hasHikes ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {summary.priceHikeCount}
          </div>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {hasHikes ? (
              <>
                <span className="font-semibold text-amber-800">
                  +{formatCurrency(summary.totalAnnualizedHikeCost, currency)}/yr
                </span>{' '}
                extra annualized cost
              </>
            ) : (
              'No billing creep detected'
            )}
          </p>
        </div>
      </button>

      {/* KPI 4: Potential Duplicate Charges */}
      <button
        type="button"
        onClick={() => onSelectTab('duplicates')}
        className={`group flex flex-col justify-between rounded-xl border p-5 text-left transition-colors ${
          hasDuplicates
            ? activeTab === 'duplicates'
              ? 'border-rose-500 bg-rose-50/40 ring-1 ring-rose-400/30'
              : 'border-rose-300 bg-white hover:border-rose-400 hover:bg-rose-50/30'
            : activeTab === 'duplicates'
              ? 'border-slate-900 bg-white ring-1 ring-slate-900/10'
              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
        }`}
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            Potential Duplicate Charges
          </span>
          {hasDuplicates ? (
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
              <Copy className="h-3 w-3 shrink-0" aria-hidden="true" />
              48h Window
            </span>
          ) : (
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-500">
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}
        </div>

        <div className="mt-3">
          <div
            className={`text-2xl font-semibold tracking-tight tabular-nums ${
              hasDuplicates ? 'text-rose-700' : 'text-slate-900'
            }`}
          >
            {summary.duplicateGroupCount}
          </div>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {hasDuplicates ? (
              <>
                <span className="font-semibold text-rose-700">
                  {formatCurrency(summary.totalDuplicateExcess, currency)}
                </span>{' '}
                potential overcharge
              </>
            ) : (
              'No identical charges within 48h'
            )}
          </p>
        </div>
      </button>
    </section>
  );
}
