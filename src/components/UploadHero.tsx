'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CopyCheck,
  FileSpreadsheet,
  Repeat,
  TrendingUp,
  Upload,
} from 'lucide-react';

interface UploadHeroProps {
  onLoadCsv: (csvText: string, fileName: string) => void;
  onTryDemo: () => void;
}

const DISALLOWED_EXTENSIONS = new Set([
  'pdf',
  'xlsx',
  'xls',
  'doc',
  'docx',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'zip',
  'rar',
  '7z',
]);

export function UploadHero({ onLoadCsv, onTryDemo }: UploadHeroProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);

  async function processFile(file: File | undefined) {
    if (!file) return;
    setErrorMessage(null);

    const ext = file.name.includes('.')
      ? file.name.split('.').pop()?.toLowerCase() ?? ''
      : '';
    if (ext && DISALLOWED_EXTENSIONS.has(ext)) {
      setErrorMessage(
        `Unsupported file type (.${ext}). Please export your bank statement as a plain-text .csv, .tsv, or .txt file.`
      );
      return;
    }

    if (file.size === 0) {
      setErrorMessage('This file is empty. Please choose a bank statement CSV with transaction rows.');
      return;
    }

    setIsReading(true);
    try {
      const text = await file.text();
      if (!text.trim()) {
        setErrorMessage('This file contains no readable text. Please choose a valid bank CSV export.');
        return;
      }
      if (text.includes('\u0000')) {
        setErrorMessage('This file appears to be binary rather than plain text. Please upload a .csv, .tsv, or .txt export.');
        return;
      }
      onLoadCsv(text, file.name);
    } catch {
      setErrorMessage('Could not read the selected file in your browser. Please try another CSV file.');
    } finally {
      setIsReading(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    void processFile(file);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    void processFile(file);
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      {/* Brand + Value Proposition */}
      <div className="mx-auto max-w-2xl text-center">
        <div className="inline-flex items-center gap-2.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 shadow-2xs">
          <span
            className="inline-flex h-5 w-5 items-center justify-center rounded bg-slate-900 text-[11px] font-bold tracking-tight text-white"
            aria-hidden="true"
          >
            SX
          </span>
          <span className="text-sm font-semibold tracking-tight text-slate-900">
            SubXray
          </span>
          <span className="h-3.5 w-px bg-slate-200" aria-hidden="true" />
          <span className="text-xs font-medium text-slate-500">
            Client-Side Bank Statement Audit
          </span>
        </div>

        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
          X-ray your bank CSV for recurring drain, silent price hikes, and double charges.
        </h1>
        <p className="mt-3.5 text-base leading-relaxed text-slate-600">
          Drop any checking or credit card CSV to audit every recurring charge directly in browser memory—zero account linking, zero uploads, instant savings simulation.
        </p>
      </div>

      {/* Main Upload Card */}
      <div className="mx-auto mt-8 max-w-3xl rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          aria-label="Upload bank statement CSV file"
          className={`group flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors ${
            isDragging
              ? 'border-slate-900 bg-slate-50'
              : 'border-slate-300 bg-slate-50/50 hover:border-slate-400 hover:bg-slate-50'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
            onChange={handleFileChange}
            className="sr-only"
          />

          <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs transition-colors group-hover:border-slate-300 group-hover:text-slate-900">
            <Upload className="h-5 w-5" aria-hidden="true" />
          </div>

          <p className="mt-4 text-sm font-semibold text-slate-900">
            {isReading
              ? 'Reading CSV in memory...'
              : isDragging
                ? 'Release to analyze your CSV locally'
                : 'Drag and drop your bank statement CSV here'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Accepts <span className="font-medium text-slate-700">.csv</span>,{' '}
            <span className="font-medium text-slate-700">.tsv</span>, or{' '}
            <span className="font-medium text-slate-700">.txt</span> exports • Parsed strictly in memory
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition-colors group-hover:border-slate-400 group-hover:bg-slate-50">
              <FileSpreadsheet className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Browse CSV File
            </span>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Instant Sample Statement CTA */}
        <div className="mt-5 flex flex-col items-center justify-between gap-4 border-t border-slate-100 pt-5 sm:flex-row">
          <div className="text-center sm:text-left">
            <p className="text-xs font-semibold text-slate-900">
              Want to inspect the X-ray before exporting your bank file?
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Load a realistic 12-month statement with 110+ messy rows, price hikes, zombies, and a 24h double-charge.
            </p>
          </div>

          <button
            type="button"
            onClick={onTryDemo}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-2xs transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Try 12-Month Sample Statement
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-4 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
          Supports exports from Chase, Amex, Capital One, BoA, Monzo, Revolut, HDFC/ICICI, Apple Card, and any standard bank CSV.
        </p>
      </div>

      {/* 3-Column Capability Strip */}
      <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700">
            <Repeat className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2 className="mt-3.5 text-sm font-semibold text-slate-900">
            Recurring Cadence X-Ray
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Normalizes messy bank strings and clusters weekly, bi-weekly, monthly, quarterly, and annual charges while ignoring groceries, coffee, and one-off spend.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-amber-200 bg-amber-50 text-amber-700">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2 className="mt-3.5 text-sm font-semibold text-slate-900">
            Silent Price-Hike Detector
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Flags subscriptions whose latest bill crept above their earlier baseline, quantifying exact percentage jumps and annualized extra cost.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-rose-200 bg-rose-50 text-rose-700">
            <CopyCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2 className="mt-3.5 text-sm font-semibold text-slate-900">
            48h Duplicate &amp; Zombie Scanner
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Catches identical merchant double-charges within 48 hours and surfaces low-dollar zombie bills recurring 4+ times so you can simulate yearly savings.
          </p>
        </div>
      </div>
    </section>
  );
}
