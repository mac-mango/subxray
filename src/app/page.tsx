'use client';

import React, { useMemo, useState } from 'react';
import { AlertCircle, SlidersHorizontal } from 'lucide-react';
import { analyzeCsv } from '@/lib/analyzer';
import { DEMO_CSV_TEXT, DEMO_STATEMENT_NAME } from '@/lib/demoData';
import type { ColumnMapping, CurrencyCode } from '@/lib/types';
import { AnalysisDashboard } from '@/components/AnalysisDashboard';
import { ColumnMappingDrawer } from '@/components/ColumnMappingDrawer';
import { KpiStrip, type DashboardTab } from '@/components/KpiStrip';
import { PrivacyBar } from '@/components/PrivacyBar';
import { UploadHero } from '@/components/UploadHero';

export default function HomePage() {
  const [csvText, setCsvText] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [mappingOverride, setMappingOverride] = useState<Partial<ColumnMapping> | undefined>(
    undefined
  );
  const [currencyOverride, setCurrencyOverride] = useState<CurrencyCode | undefined>(undefined);
  const [activeTab, setActiveTab] = useState<DashboardTab>('subscriptions');
  const [markedToCancel, setMarkedToCancel] = useState<Set<string>>(() => new Set());
  const [isMappingDrawerOpen, setIsMappingDrawerOpen] = useState(false);

  const analysisResult = useMemo(() => {
    if (!csvText) return null;
    return analyzeCsv(csvText, {
      mappingOverride,
      currencyOverride,
    });
  }, [csvText, mappingOverride, currencyOverride]);

  const activeCurrency: CurrencyCode =
    currencyOverride ?? analysisResult?.currency ?? 'USD';

  const activeMapping: ColumnMapping | null = useMemo(() => {
    if (!analysisResult) return null;
    return {
      ...analysisResult.metadata.detectedMapping,
      ...mappingOverride,
    };
  }, [analysisResult, mappingOverride]);

  function handleLoadCsv(text: string, name: string) {
    setCsvText(text);
    setFileName(name);
    setMappingOverride(undefined);
    setCurrencyOverride(undefined);
    setMarkedToCancel(new Set());
    setActiveTab('subscriptions');
    setIsMappingDrawerOpen(false);
  }

  function handleTryDemo() {
    handleLoadCsv(DEMO_CSV_TEXT, DEMO_STATEMENT_NAME);
  }

  function handleClearData() {
    setCsvText(null);
    setFileName(null);
    setMappingOverride(undefined);
    setCurrencyOverride(undefined);
    setMarkedToCancel(new Set());
    setActiveTab('subscriptions');
    setIsMappingDrawerOpen(false);
  }

  function handleToggleCancel(merchantKey: string) {
    setMarkedToCancel((prev) => {
      const next = new Set(prev);
      if (next.has(merchantKey)) {
        next.delete(merchantKey);
      } else {
        next.add(merchantKey);
      }
      return next;
    });
  }

  function handleResetCancel() {
    setMarkedToCancel(new Set());
  }

  function handleApplyMapping(mapping: ColumnMapping, currency: CurrencyCode) {
    setMappingOverride(mapping);
    setCurrencyOverride(currency);
    setMarkedToCancel(new Set());
  }

  function handleResetMapping() {
    setMappingOverride(undefined);
    setCurrencyOverride(undefined);
    setMarkedToCancel(new Set());
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <PrivacyBar
        fileName={fileName}
        result={analysisResult}
        currency={activeCurrency}
        onCurrencyChange={(code) => setCurrencyOverride(code)}
        onOpenMapping={() => setIsMappingDrawerOpen(true)}
        onClearData={handleClearData}
      />

      <main>
        {!analysisResult ? (
          <UploadHero onLoadCsv={handleLoadCsv} onTryDemo={handleTryDemo} />
        ) : (
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
            {/* Parse Warnings / Zero-Row Guardrail Banner */}
            {(analysisResult.warnings.length > 0 ||
              analysisResult.metadata.parsedTransactionCount === 0) && (
              <div
                role="alert"
                className="mb-6 flex flex-col items-start justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                  <div className="text-xs text-amber-900">
                    <p className="font-semibold">
                      {analysisResult.metadata.parsedTransactionCount === 0
                        ? 'No transactions could be parsed with the current column mapping.'
                        : 'Parser notices for this CSV file:'}
                    </p>
                    {analysisResult.warnings.length > 0 && (
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-800">
                        {analysisResult.warnings.map((warning, idx) => (
                          <li key={idx}>{warning}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsMappingDrawerOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100/60"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  Map Columns
                </button>
              </div>
            )}

            {/* Executive KPI Cards */}
            <KpiStrip
              summary={analysisResult.summary}
              currency={analysisResult.currency}
              activeTab={activeTab}
              onSelectTab={setActiveTab}
            />

            {/* Tabbed Audit Dashboard & Sticky Savings Simulator */}
            <AnalysisDashboard
              result={analysisResult}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              markedToCancel={markedToCancel}
              onToggleCancel={handleToggleCancel}
              onResetCancel={handleResetCancel}
            />
          </div>
        )}
      </main>

      {analysisResult && activeMapping && (
        <ColumnMappingDrawer
          isOpen={isMappingDrawerOpen}
          metadata={analysisResult.metadata}
          currentMapping={activeMapping}
          currentCurrency={activeCurrency}
          onClose={() => setIsMappingDrawerOpen(false)}
          onApply={handleApplyMapping}
          onReset={handleResetMapping}
        />
      )}
    </div>
  );
}
