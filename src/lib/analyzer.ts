import Papa from 'papaparse';
import {
  CURRENCIES,
  type AnalysisResult,
  type AnalyzeOptions,
  type Cadence,
  type ColumnMapping,
  type Confidence,
  type CurrencyCode,
  type DuplicateGroup,
  type MerchantGroup,
  type PriceHike,
  type RawTransaction,
  type SubscriptionGroup,
} from './types';

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

const CADENCE_MULTIPLIER: Record<Cadence, number> = {
  Weekly: 52,
  'Bi-weekly': 26,
  Monthly: 12,
  Quarterly: 4,
  Annual: 1,
};

const CADENCE_BANDS: Array<{
  cadence: Cadence;
  minDays: number;
  maxDays: number;
  toleranceMin: number;
  toleranceMax: number;
}> = [
  { cadence: 'Weekly', minDays: 6, maxDays: 8, toleranceMin: 5, toleranceMax: 9 },
  { cadence: 'Bi-weekly', minDays: 13, maxDays: 15, toleranceMin: 12, toleranceMax: 16 },
  { cadence: 'Monthly', minDays: 26, maxDays: 35, toleranceMin: 24, toleranceMax: 37 },
  { cadence: 'Quarterly', minDays: 85, maxDays: 96, toleranceMin: 81, toleranceMax: 100 },
  { cadence: 'Annual', minDays: 355, maxDays: 375, toleranceMin: 348, toleranceMax: 382 },
];

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const US_STATE_AND_COUNTRY_CODES = new Set([
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
  'DC', 'US', 'USA', 'UK', 'GB', 'IE', 'NL', 'SG', 'AU', 'DE',
  'FR', 'ES', 'IT', 'SE', 'LU',
]);

const CITY_PHRASES = [
  'ONE APPLE PARK WAY',
  'SAN FRANCISCO',
  'MOUNTAIN VIEW',
  'LOS ANGELES',
  'SANTA CLARA',
  'LOS GATOS',
  'MENLO PARK',
  'PALO ALTO',
  'NEW YORK',
  'SAN JOSE',
  'SAN MATEO',
  'BENTONVILLE',
  'CUPERTINO',
  'SEATTLE',
  'REDMOND',
  'BROOKLYN',
  'AUSTIN',
  'ATLANTA',
  'CHICAGO',
  'BOSTON',
  'DENVER',
  'BEAVERTON',
  'DUBLIN',
  'LONDON',
  'AMSTERDAM',
  'STOCKHOLM',
  'LUXEMBOURG',
  'TORONTO',
  'MUMBAI',
  'BENGALURU',
  'BANGALORE',
];

const BRAND_CASING: Record<string, string> = {
  openai: 'OpenAI',
  chatgpt: 'ChatGPT',
  youtube: 'YouTube',
  github: 'GitHub',
  '1password': '1Password',
  icloud: 'iCloud',
  nytimes: 'NYTimes',
  linkedin: 'LinkedIn',
  dropbox: 'Dropbox',
  netflix: 'Netflix',
  spotify: 'Spotify',
  hulu: 'Hulu',
  aws: 'AWS',
  hbo: 'HBO',
  cvs: 'CVS',
  ymca: 'YMCA',
  la: 'LA',
  usa: 'USA',
  tv: 'TV',
  ai: 'AI',
  it: 'IT',
  uk: 'UK',
  espn: 'ESPN',
  cnn: 'CNN',
  bbc: 'BBC',
  ibm: 'IBM',
};

const IGNORED_TRANSFER_OR_INCOME_PATTERNS: RegExp[] = [
  /\bPAYMENT\s+THANK\s+YOU\b/i,
  /\bAUTO\s*-?\s*PAY\b/i,
  /\bCC\s+PAYMENT\b/i,
  /\bCREDIT\s+CARD\s+(?:PAYMENT|PMT|AUTOPAY)\b/i,
  /\bCARD\s+PAYMENT\b/i,
  /\bCHASE\s+CREDIT\s+CRD\b/i,
  /\bAMEX\s+EPAYMENT\b/i,
  /\bCITI\s+AUTOPAY\b/i,
  /\bDIRECT\s+DEPOSIT\b/i,
  /\bPAYROLL\b/i,
  /\bSALARY\b/i,
  /\bACH\s+CREDIT\b/i,
  /\bINTEREST\s+PAID\b/i,
  /\bINTEREST\s+CREDIT\b/i,
  /\bDIVIDEND\b/i,
  /\bTAX\s+REFUND\b/i,
  /\bREFUND\b/i,
  /\bREVERSAL\b/i,
  /\bCHARGEBACK\b/i,
  /\bCASH\s*BACK\b/i,
  /\bTRANSFER\b/i,
  /\bATM\s+WITHDRAWAL\b/i,
  /\bMOBILE\s+DEPOSIT\b/i,
  /\bCHECK\s+DEPOSIT\b/i,
  /\bVENMO\s+CASHOUT\b/i,
];

const INCOME_SIGNAL_PATTERNS: RegExp[] = [
  /\bPAYROLL\b/i,
  /\bDIRECT\s+DEPOSIT\b/i,
  /\bSALARY\b/i,
  /\bPAYMENT\s+THANK\s+YOU\b/i,
  /\bACH\s+CREDIT\b/i,
  /\bINTEREST\s+PAID\b/i,
  /\bREFUND\b/i,
];

const ANNUAL_KEYWORD_PATTERN =
  /\b(ANNUAL|ANNUALLY|YEARLY|12[\s-]?MONTH|RENEWAL|MEMBERSHIP|PRIME\s+MEMBERSHIP|AMAZON\s+PRIME)\b/i;

const SUMMARY_OR_BALANCE_ROW_PATTERNS: RegExp[] = [
  /^(?:opening|closing|beginning|ending|starting|previous|prior|current|available|ledger|account|running)\s+balance\b/i,
  /^balance\s+(?:forward|brought\s+forward|carried\s+forward|b\/f|c\/f)\b/i,
  /^(?:statement\s+|grand\s+|sub\s*-?\s*)?total(?:\s+(?:debits?|credits?|withdrawals?|deposits?|charges?|spend|payments?|amount|outflows?|inflows?|transactions?|activity))?\s*:?$/i,
  /^subtotal\b/i,
  /^net\s+(?:change|total|activity)\b/i,
];

function isSummaryOrBalanceRow(rawDescription: string): boolean {
  const trimmed = rawDescription.trim();
  if (!trimmed) return false;
  return SUMMARY_OR_BALANCE_ROW_PATTERNS.some((pat) => pat.test(trimmed));
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function stdDev(values: number[]): number {
  if (values.length <= 1) return 0;
  const avg = mean(values);
  const variance =
    values.reduce((acc, v) => acc + (v - avg) * (v - avg), 0) / values.length;
  return Math.sqrt(variance);
}

function toISODate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function detectCurrency(samples: string[]): CurrencyCode {
  const scores: Record<CurrencyCode, number> = {
    USD: 0,
    GBP: 0,
    EUR: 0,
    INR: 0,
  };

  for (const raw of samples) {
    if (!raw) continue;
    if (raw.includes('£') || /\bGBP\b/i.test(raw)) scores.GBP += 3;
    if (raw.includes('€') || /\bEUR\b/i.test(raw)) scores.EUR += 3;
    if (raw.includes('₹') || /\bINR\b/i.test(raw) || /\bRs\.?(?=\s|\d|$)/i.test(raw)) {
      scores.INR += 3;
    }
    if (raw.includes('$') || /\bUSD\b/i.test(raw)) scores.USD += 2;
  }

  let best: CurrencyCode = 'USD';
  let bestScore = 0;
  const order: CurrencyCode[] = ['GBP', 'EUR', 'INR', 'USD'];
  for (const code of order) {
    if (scores[code] > bestScore) {
      bestScore = scores[code];
      best = code;
    }
  }
  return best;
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  const symbol = CURRENCIES[currency]?.symbol ?? '$';
  const isNeg = amount < 0;
  const absFormatted = Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${isNeg ? '-' : ''}${symbol}${absFormatted}`;
}

function buildValidUtcDate(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): Date | null {
  let fullYear = year;
  if (fullYear < 100) {
    fullYear = fullYear >= 70 ? 1900 + fullYear : 2000 + fullYear;
  }
  if (fullYear < 1990 || fullYear > 2100) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null;
  }
  const dt = new Date(Date.UTC(fullYear, month - 1, day, hour, minute, second));
  if (
    dt.getUTCFullYear() !== fullYear ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return dt;
}

export function parseFlexibleDate(raw: string, preferDMY = false): Date | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^["']|["']$/g, '').trim();
  if (!cleaned) return null;

  // 1. ISO YYYY-MM-DD or YYYY/MM/DD with optional time
  const isoMatch = cleaned.match(
    /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/,
  );
  if (isoMatch) {
    return buildValidUtcDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
      isoMatch[4] ? Number(isoMatch[4]) : 0,
      isoMatch[5] ? Number(isoMatch[5]) : 0,
      isoMatch[6] ? Number(isoMatch[6]) : 0,
    );
  }

  // 2. DD-MMM-YYYY or DD MMM YYYY or DD-MMM-YY
  const dmyAlphaMatch = cleaned.match(
    /^(\d{1,2})[\s\-\/]+([A-Za-z]{3,9})[\s\-\/,]+(\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (dmyAlphaMatch) {
    const month = MONTH_MAP[dmyAlphaMatch[2].toLowerCase()];
    if (month) {
      return buildValidUtcDate(
        Number(dmyAlphaMatch[3]),
        month,
        Number(dmyAlphaMatch[1]),
        dmyAlphaMatch[4] ? Number(dmyAlphaMatch[4]) : 0,
        dmyAlphaMatch[5] ? Number(dmyAlphaMatch[5]) : 0,
        dmyAlphaMatch[6] ? Number(dmyAlphaMatch[6]) : 0,
      );
    }
  }

  // 3. MMM DD, YYYY or MMM DD YYYY
  const mdyAlphaMatch = cleaned.match(
    /^([A-Za-z]{3,9})[\s\-\/]+(\d{1,2}),?[\s\-\/]+(\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (mdyAlphaMatch) {
    const month = MONTH_MAP[mdyAlphaMatch[1].toLowerCase()];
    if (month) {
      return buildValidUtcDate(
        Number(mdyAlphaMatch[3]),
        month,
        Number(mdyAlphaMatch[2]),
        mdyAlphaMatch[4] ? Number(mdyAlphaMatch[4]) : 0,
        mdyAlphaMatch[5] ? Number(mdyAlphaMatch[5]) : 0,
        mdyAlphaMatch[6] ? Number(mdyAlphaMatch[6]) : 0,
      );
    }
  }

  // 4. Numeric MM/DD/YYYY or DD/MM/YYYY (slashes, dashes, or dots)
  const numMatch = cleaned.match(
    /^(\d{1,2})([\/\-.])(\d{1,2})\2(\d{2,4})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (numMatch) {
    const first = Number(numMatch[1]);
    const sep = numMatch[2];
    const second = Number(numMatch[3]);
    const year = Number(numMatch[4]);
    const h = numMatch[5] ? Number(numMatch[5]) : 0;
    const m = numMatch[6] ? Number(numMatch[6]) : 0;
    const s = numMatch[7] ? Number(numMatch[7]) : 0;

    if (first > 12 && second <= 12) {
      return buildValidUtcDate(year, second, first, h, m, s);
    }
    if (second > 12 && first <= 12) {
      return buildValidUtcDate(year, first, second, h, m, s);
    }
    // Ambiguous: dot separator strongly favors DMY (European), otherwise preferDMY
    const useDMY = sep === '.' ? true : preferDMY;
    return useDMY
      ? buildValidUtcDate(year, second, first, h, m, s)
      : buildValidUtcDate(year, first, second, h, m, s);
  }

  return null;
}

function inferPreferDMY(
  dateSamples: string[],
  delimiter: string,
  currency: CurrencyCode,
): boolean {
  let dmyEvidence = 0;
  let mdyEvidence = 0;
  let dotCount = 0;

  for (const raw of dateSamples) {
    const cleaned = raw.trim();
    const match = cleaned.match(/^(\d{1,2})([\/\-.])(\d{1,2})\2(\d{2,4})/);
    if (!match) continue;
    const a = Number(match[1]);
    const sep = match[2];
    const b = Number(match[3]);
    if (sep === '.') dotCount += 1;
    if (a > 12 && b <= 12) dmyEvidence += 1;
    else if (b > 12 && a <= 12) mdyEvidence += 1;
  }

  if (dmyEvidence > mdyEvidence) return true;
  if (mdyEvidence > dmyEvidence) return false;
  if (dotCount > 0) return true;
  if (delimiter === ';' || currency === 'GBP' || currency === 'EUR' || currency === 'INR') {
    return true;
  }
  return false;
}

function parseAmountValue(raw: string, preferEuropeanDecimal: boolean): number | null {
  if (!raw) return null;
  let s = raw.trim();
  if (!s || s === '-' || s === '--' || /^n\/?a$/i.test(s)) return null;

  let isNegative = false;
  // Accounting parentheses: (15.49) or ($15.49)
  const parenMatch = s.match(/^\((.+)\)$/);
  if (parenMatch) {
    isNegative = true;
    s = parenMatch[1].trim();
  }

  // Trailing or leading minus sign
  if (s.endsWith('-')) {
    isNegative = true;
    s = s.slice(0, -1).trim();
  }
  if (s.startsWith('-')) {
    isNegative = true;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }

  // Strip currency symbols and labels
  s = s
    .replace(/[$£€₹]/g, '')
    .replace(/\b(?:USD|GBP|EUR|INR|Rs\.?)\b/gi, '')
    .replace(/\s+/g, '')
    .trim();

  // Check sign again in case it was after the symbol (e.g. $-15.49)
  if (s.startsWith('-')) {
    isNegative = true;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }

  if (!s || !/\d/.test(s)) return null;

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  if (hasComma && hasDot) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      // European: 1.234,56
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      // US/UK: 1,234.56
      s = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    // Check if comma is decimal separator (e.g. 15,49 or 15,5) vs thousands (1,234)
    const commaMatches = s.match(/,/g);
    if (commaMatches && commaMatches.length === 1 && /,\d{1,2}$/.test(s)) {
      s = s.replace(',', '.');
    } else if (preferEuropeanDecimal && commaMatches && commaMatches.length === 1 && !/,\d{3}$/.test(s)) {
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (hasDot) {
    // Handle European dot-thousands numbers without decimal comma (e.g. 1.250.000 or 1.250 in EUR)
    if (/^\d{1,3}(?:\.\d{3}){2,}$/.test(s)) {
      s = s.replace(/\./g, '');
    } else if (preferEuropeanDecimal && /^\d{1,3}\.\d{3}$/.test(s)) {
      s = s.replace(/\./g, '');
    }
  }

  if (!/^\d+(?:\.\d+)?$/.test(s)) return null;
  const num = Number.parseFloat(s);
  if (!Number.isFinite(num)) return null;

  return isNegative ? -Math.abs(num) : Math.abs(num);
}

function normalizeHeaderCell(cell: string): string {
  return cell
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s/.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isExcludedAmountHeader(h: string): boolean {
  return /\b(balance|running|closing|available|check|cheque|ref|reference|number|no\.?|id|category|type|status|currency|code)\b/.test(
    h,
  );
}

function isDateHeader(h: string): boolean {
  return /^(?:trans(?:action)?\s*|post(?:ing|ed)?\s*|value\s*|booking\s*|settled\s*|txn\s*|entry\s*)?date(?:time)?$/.test(
    h,
  ) || /\b(?:trans(?:action)?\s*date|post(?:ing|ed)?\s*date|value\s*date|txn\s*date)\b/.test(h);
}

function isDescriptionHeader(h: string): boolean {
  return /\b(description|desc|merchant|payee|narrative|memo|details|particulars|counterparty|beneficiary|vendor|remarks|concept|transaction\s+details|merchant\s+name)\b/.test(
    h,
  ) || h === 'name' || h === 'transaction';
}

function isDebitHeader(h: string): boolean {
  if (isExcludedAmountHeader(h)) return false;
  return (
    /\b(debit|withdrawal|withdrawals|paid\s+out|money\s+out|outflow|debit\s+amount|charge|charges|spent|expense|payments?\s+out)\b/.test(
      h,
    ) || h === 'dr'
  );
}

function isCreditHeader(h: string): boolean {
  if (isExcludedAmountHeader(h)) return false;
  return (
    /\b(credit|deposit|deposits|paid\s+in|money\s+in|inflow|credit\s+amount|received)\b/.test(
      h,
    ) || h === 'cr'
  );
}

function isSingleAmountHeader(h: string): boolean {
  if (isExcludedAmountHeader(h) || isDebitHeader(h) || isCreditHeader(h)) {
    return false;
  }
  return /\b(amount|amt|value|total|sum|net\s+amount|transaction\s+amount)\b/.test(h);
}

interface HeaderCandidate {
  headerRowIndex: number;
  score: number;
  mapping: ColumnMapping;
}

function detectColumnsForHeaderRow(
  rows: string[][],
  headerRowIndex: number,
  delimiter: string,
): HeaderCandidate {
  const headerRow = rows[headerRowIndex] ?? [];
  const normalized = headerRow.map(normalizeHeaderCell);
  const nonEmptyCount = normalized.filter((c) => c.length > 0).length;

  let dateCol = -1;
  let descriptionCol = -1;
  let amountCol: number | null = null;
  let debitCol: number | null = null;
  let creditCol: number | null = null;
  let score = 0;

  // Reject rows where most cells look like dates or pure numbers (data row, not header)
  let dataLikeCells = 0;
  for (const rawCell of headerRow) {
    const trimmed = rawCell.trim();
    if (!trimmed) continue;
    if (parseFlexibleDate(trimmed) !== null || parseAmountValue(trimmed, delimiter === ';') !== null) {
      dataLikeCells += 1;
    }
  }
  if (nonEmptyCount < 2 || (nonEmptyCount > 0 && dataLikeCells / nonEmptyCount > 0.5)) {
    return {
      headerRowIndex,
      score: -10,
      mapping: {
        headerRowIndex,
        dateCol: 0,
        descriptionCol: 1,
        amountMode: 'single',
        amountCol: Math.min(2, Math.max(0, headerRow.length - 1)),
        debitCol: null,
        creditCol: null,
        spendSign: 'auto',
      },
    };
  }

  for (let i = 0; i < normalized.length; i++) {
    const h = normalized[i];
    if (!h) continue;
    if (dateCol === -1 && isDateHeader(h)) {
      dateCol = i;
      score += 4;
    } else if (descriptionCol === -1 && isDescriptionHeader(h)) {
      descriptionCol = i;
      score += 4;
    } else if (debitCol === null && isDebitHeader(h)) {
      debitCol = i;
      score += 4;
    } else if (creditCol === null && isCreditHeader(h)) {
      creditCol = i;
      score += 2;
    } else if (amountCol === null && isSingleAmountHeader(h)) {
      amountCol = i;
      score += 4;
    }
  }

  const amountMode = debitCol !== null ? 'split' : 'single';
  if (amountMode === 'split') {
    amountCol = null;
  } else {
    debitCol = null;
    creditCol = null;
  }

  // Fallback heuristics from data rows immediately following this header row
  const sampleDataRows = rows
    .slice(headerRowIndex + 1, headerRowIndex + 12)
    .filter((r) => r.some((c) => c.trim().length > 0));

  const maxCols = Math.max(
    headerRow.length,
    ...sampleDataRows.map((r) => r.length),
  );

  if (dateCol === -1) {
    for (let c = 0; c < maxCols; c++) {
      const hits = sampleDataRows.filter((r) => parseFlexibleDate(r[c] ?? '') !== null).length;
      if (hits > 0 && hits >= Math.ceil(sampleDataRows.length * 0.5)) {
        dateCol = c;
        score += 1;
        break;
      }
    }
  }

  if (amountMode === 'single' && amountCol === null) {
    for (let c = 0; c < maxCols; c++) {
      if (c === dateCol || c === descriptionCol) continue;
      if (normalized[c] && isExcludedAmountHeader(normalized[c])) continue;
      const hits = sampleDataRows.filter(
        (r) => parseAmountValue(r[c] ?? '', delimiter === ';') !== null,
      ).length;
      if (hits > 0 && hits >= Math.ceil(sampleDataRows.length * 0.5)) {
        amountCol = c;
        score += 1;
        break;
      }
    }
  }

  if (descriptionCol === -1) {
    let bestTextCol = -1;
    let bestAvgLen = -1;
    for (let c = 0; c < maxCols; c++) {
      if (c === dateCol || c === amountCol || c === debitCol || c === creditCol) continue;
      const texts = sampleDataRows
        .map((r) => (r[c] ?? '').trim())
        .filter((v) => v.length > 0 && parseAmountValue(v, delimiter === ';') === null);
      if (texts.length === 0) continue;
      const avgLen = texts.reduce((acc, v) => acc + v.length, 0) / texts.length;
      if (avgLen > bestAvgLen) {
        bestAvgLen = avgLen;
        bestTextCol = c;
      }
    }
    descriptionCol = bestTextCol !== -1 ? bestTextCol : dateCol === 0 ? 1 : 0;
  }

  // Validate next data rows match detected columns for a strong confidence bonus
  if (sampleDataRows.length > 0 && dateCol !== -1) {
    const validNextRows = sampleDataRows.filter((r) => {
      const hasDate = parseFlexibleDate(r[dateCol] ?? '', delimiter === ';') !== null;
      const hasAmt =
        amountMode === 'single'
          ? amountCol !== null &&
            parseAmountValue(r[amountCol] ?? '', delimiter === ';') !== null
          : (debitCol !== null &&
              parseAmountValue(r[debitCol] ?? '', delimiter === ';') !== null) ||
            (creditCol !== null &&
              parseAmountValue(r[creditCol] ?? '', delimiter === ';') !== null);
      return hasDate && hasAmt;
    }).length;
    if (validNextRows > 0) {
      score += Math.min(4, Math.ceil((validNextRows / sampleDataRows.length) * 4));
    }
  }

  return {
    headerRowIndex,
    score,
    mapping: {
      headerRowIndex,
      dateCol: dateCol !== -1 ? dateCol : 0,
      descriptionCol: descriptionCol !== -1 ? descriptionCol : 1,
      amountMode,
      amountCol: amountMode === 'single' ? (amountCol ?? Math.min(2, Math.max(0, maxCols - 1))) : null,
      debitCol: amountMode === 'split' ? debitCol : null,
      creditCol: amountMode === 'split' ? creditCol : null,
      spendSign: 'auto',
    },
  };
}

function parseRowsWithBestDelimiter(csvText: string): {
  delimiter: string;
  rows: string[][];
  bestHeader: HeaderCandidate;
} {
  const cleanedText = csvText.replace(/^\uFEFF/, '');
  const candidates: Array<{ delimiter: string; rows: string[][]; bestHeader: HeaderCandidate; totalScore: number }> = [];

  for (const delimiter of [',', ';', '\t', '|']) {
    const parsed = Papa.parse<string[]>(cleanedText, {
      delimiter,
      header: false,
      skipEmptyLines: false,
    });
    const rawRows = (parsed.data ?? []).map((row) =>
      Array.isArray(row) ? row.map((cell) => (cell == null ? '' : String(cell))) : [],
    );

    // Trim trailing completely empty rows
    while (
      rawRows.length > 0 &&
      rawRows[rawRows.length - 1].every((c) => c.trim() === '')
    ) {
      rawRows.pop();
    }

    const scanLimit = Math.min(15, Math.max(0, rawRows.length - 1));
    let bestHeader: HeaderCandidate = {
      headerRowIndex: 0,
      score: -100,
      mapping: {
        headerRowIndex: 0,
        dateCol: 0,
        descriptionCol: 1,
        amountMode: 'single',
        amountCol: 2,
        debitCol: null,
        creditCol: null,
        spendSign: 'auto',
      },
    };

    for (let r = 0; r <= scanLimit; r++) {
      if (rawRows[r].every((c) => c.trim() === '')) continue;
      const cand = detectColumnsForHeaderRow(rawRows, r, delimiter);
      if (cand.score > bestHeader.score) {
        bestHeader = cand;
      }
    }

    // Measure consistent multi-column data rows after bestHeader
    const headerLen = rawRows[bestHeader.headerRowIndex]?.length ?? 0;
    const dataRows = rawRows
      .slice(bestHeader.headerRowIndex + 1, bestHeader.headerRowIndex + 25)
      .filter((r) => r.some((c) => c.trim().length > 0));
    const consistentWidthRows =
      headerLen >= 3
        ? dataRows.filter((r) => r.length === headerLen).length
        : 0;
    const totalScore =
      bestHeader.score * 10 +
      (headerLen >= 3 ? 15 : 0) +
      Math.min(10, consistentWidthRows);

    candidates.push({ delimiter, rows: rawRows, bestHeader, totalScore });
  }

  candidates.sort((a, b) => b.totalScore - a.totalScore);
  const winner = candidates[0];
  return {
    delimiter: winner.delimiter,
    rows: winner.rows,
    bestHeader: winner.bestHeader,
  };
}

function titleCaseMerchant(cleaned: string): string {
  const words = cleaned
    .split(/\s+/)
    .filter((w) => w.length > 0);

  return words
    .map((word) => {
      const lower = word.toLowerCase();
      if (BRAND_CASING[lower]) return BRAND_CASING[lower];
      if (/^[0-9]+[a-z]+$/i.test(word)) {
        // e.g. 1password handled above; 24hr -> 24hr
        return word.charAt(0) + word.slice(1).toLowerCase();
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export function normalizeMerchant(raw: string): {
  merchantKey: string;
  merchantName: string;
} {
  const original = (raw ?? '').trim();
  if (!original) {
    return { merchantKey: 'unknown-merchant', merchantName: 'Unknown Merchant' };
  }

  let s = original.toUpperCase();

  // Detect special fallback brands before stripping prefixes
  const isAppleBill = /\bAPPLE\.COM\/BILL\b/i.test(s);
  const isAmazonMktp = /\b(?:AMZN\s+MKTP|AMAZON\s+MKTP|AMZN\.COM)\b/i.test(s);
  const isAmazonPrime = /\b(?:AMAZON\s+PRIME|PRIME\s+MEMBERSHIP|AMZN\s+PRIME)\b/i.test(s);
  const isGooglePrefix = /\bGOOGLE\s*\*/i.test(s);
  const isUberTrip = /\bUBER\s*\*?\s*TRIP\b/i.test(s);

  if (isAmazonPrime) {
    return { merchantKey: 'amazon-prime', merchantName: 'Amazon Prime' };
  }

  if (isUberTrip) {
    return { merchantKey: 'uber', merchantName: 'Uber' };
  }

  // Handle UPI slash-delimited bank narrations (e.g. UPI/NETFLIX/123456789/PAY)
  if (/^UPI[\/\-]/i.test(s)) {
    const parts = s.split(/[\/\-]+/).map((p) => p.trim()).filter(Boolean);
    // Drop leading 'UPI', pure numeric IDs, and VPA/bank suffixes
    const meaningful = parts.slice(1).filter(
      (p) =>
        !/^\d{4,}$/.test(p) &&
        !/^(?:UPI|PAY|PAYMENT|PAYTM|OKHDFCBANK|OKAXIS|OKICICI|OKSBI|YBL|IBL|AXL|DR|CR|IN)$/i.test(p) &&
        !p.includes('@'),
    );
    if (meaningful.length > 0) {
      s = meaningful[0];
    }
  }

  // Remove common banking transaction prefixes (iteratively so stacked prefixes like "RECURRING DEBIT CARD PAYPAL *" all strip cleanly)
  const prefixPatterns: RegExp[] = [
    /^(?:RECURRING\s+(?:DEBIT\s+CARD|CARD\s+PURCHASE|PAYMENT|PMT|ACH)?\s*)/i,
    /^(?:DEBIT\s+CARD\s+(?:PURCHASE\s*)?)/i,
    /^(?:POS\s+(?:DEBIT\s+|PURCHASE\s+)?)/i,
    /^(?:ACH\s+(?:DEBIT\s+|WITHDRAWAL\s+|ELECTRONIC\s+)?)/i,
    /^(?:CHECKCARD\s+\d*\s*)/i,
    /^(?:VISA\s+(?:DDA\s+PUR\s+|PURCHASE\s+)?)/i,
    /^(?:MASTERCARD\s+(?:PURCHASE\s+)?)/i,
    /^(?:CARD\s+PURCHASE\s+)/i,
    /^(?:ONLINE\s+PURCHASE\s+)/i,
    /^(?:INTL\s+)/i,
    /^(?:PAYPAL\s*\*\s*)/i,
    /^(?:PP\s*\*\s*)/i,
    /^(?:SQ\s*\*\s*)/i,
    /^(?:TST\s*\*\s*)/i,
    /^(?:FS\s*\*\s*)/i,
    /^(?:SP\s+)/i,
    /^(?:GOOGLE\s*\*\s*)/i,
    /^(?:APPLE\.COM\/BILL\s*)/i,
    /^(?:AMZN\s+MKTP(?:\s+US)?\s*\*?\s*)/i,
    /^(?:UPI\s*[\/\*]\s*)/i,
  ];

  let changed = true;
  let guard = 0;
  while (changed && guard < 8) {
    changed = false;
    guard += 1;
    for (const pat of prefixPatterns) {
      const next = s.replace(pat, '').trim();
      if (next !== s) {
        s = next;
        changed = true;
      }
    }
  }

  // Strip asterisks separating brand and sub-product (e.g. OPENAI *CHATGPT -> OPENAI CHATGPT, ADOBE *CREATIVE -> ADOBE CREATIVE)
  // First strip reference codes right after asterisk (e.g. US*2K9L4M1P0 or *AB12CD34)
  s = s.replace(/\*[A-Z0-9]*\d[A-Z0-9]{3,}\b/g, ' ');
  s = s.replace(/\*/g, ' ');

  // Strip phone numbers (866-579-7172, 1-800-555-1234, (800) 555-1234, 800.555.1234, 10-digit bare)
  s = s.replace(/(?:\+?1[\s\-.]?)?(?:\(\d{3}\)|\d{3})[\s\-.]\d{3}[\s\-.]\d{4}/g, ' ');
  s = s.replace(/\b\d{10,11}\b/g, ' ');

  // Strip trailing or embedded dates (01/15/2025, 01/15, 2025-01-15, 03-14)
  s = s.replace(/\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/g, ' ');
  s = s.replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, ' ');

  // Strip store/location numbers (#1234, STORE #45, STORE 04812, LOC 123, UNIT 4)
  s = s.replace(/\b(?:STORE|LOC|LOCATION|BRANCH|UNIT|MKT)\s*#?\s*\d+\b/g, ' ');
  s = s.replace(/#\s*[A-Z0-9-]+\b/g, ' ');

  // Strip URL domains and prefixes without literal protocol strings
  s = s.replace(/\bWWW\./g, '');
  s = s.replace(/\.(?:COM|IO|CO|NET|ORG|AI|APP|TV|SO|UK|DE|IN|FR|CA|EU)\b(?:\/[A-Z0-9._-]+)?/g, ' ');

  // Strip reference / transaction IDs (REF#..., TXN..., ID:..., long digit strings >= 4 digits, mixed hex/alphanumeric codes >= 6 chars containing both letters and digits)
  s = s.replace(/\b(?:REF|TXN|ID|WEB\s+ID|PPD\s+ID|CCD\s+ID|CONF|AUTH)[:\s#-]*[A-Z0-9]+\b/g, ' ');
  s = s.replace(/\b\d{4,}\b/g, ' ');
  s = s.replace(/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6,}\b/g, (token) => {
    // Preserve known brand names that start with a digit like 1PASSWORD
    if (/^1PASSWORD$/i.test(token)) return token;
    return ' ';
  });

  // Strip punctuation (keep letters, digits, spaces, ampersand, plus)
  s = s.replace(/[^A-Z0-9\s&+]/g, ' ').replace(/\s+/g, ' ').trim();

  // Strip city phrases
  for (const city of CITY_PHRASES) {
    const cityRe = new RegExp(`\\b${city.replace(/\s+/g, '\\s+')}\\b`, 'g');
    const candidate = s.replace(cityRe, ' ').replace(/\s+/g, ' ').trim();
    if (candidate.length > 0) {
      s = candidate;
    }
  }

  // Strip trailing state/country codes and generic billing noise tokens
  const trailingNoise = new Set([
    'INC',
    'LLC',
    'LTD',
    'CORP',
    'LIMITED',
    'GMBH',
    'BV',
    'PTE',
    'PLC',
    'BILLING',
    'BILL',
    'SUBSCR',
    'SUBSCRIPTION',
    'SUBS',
    'RENEWAL',
    'ANNUAL',
    'MONTHLY',
    'ONLINE',
    'MKT',
    'HELP',
  ]);

  const tokens = s.split(/\s+/).filter(Boolean);
  while (tokens.length > 1) {
    const last = tokens[tokens.length - 1];
    if (US_STATE_AND_COUNTRY_CODES.has(last) || trailingNoise.has(last)) {
      tokens.pop();
    } else {
      break;
    }
  }
  s = tokens.join(' ').trim();

  // Guard against over-stripping
  if (!s || US_STATE_AND_COUNTRY_CODES.has(s) || s.length <= 1) {
    if (isAppleBill) return { merchantKey: 'apple', merchantName: 'Apple' };
    if (isAmazonMktp) return { merchantKey: 'amazon', merchantName: 'Amazon' };
    if (isGooglePrefix) return { merchantKey: 'google', merchantName: 'Google' };
    // Fallback to raw cleaned letters
    const fallback = original
      .replace(/[^A-Za-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .slice(0, 3)
      .join(' ');
    const fbName = fallback ? titleCaseMerchant(fallback) : 'Unknown Merchant';
    const fbKey = fbName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'unknown-merchant';
    return { merchantKey: fbKey, merchantName: fbName };
  }

  const merchantName = titleCaseMerchant(s);
  const merchantKey =
    merchantName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'unknown-merchant';

  return { merchantKey, merchantName };
}

function isIgnoredTransferOrIncomeDesc(rawDescription: string): boolean {
  return IGNORED_TRANSFER_OR_INCOME_PATTERNS.some((pat) => pat.test(rawDescription));
}

function detectSpendSignConvention(
  rawValues: Array<{ value: number; description: string }>,
): 'negative-is-spend' | 'positive-is-spend' {
  let incomePos = 0;
  let incomeNeg = 0;
  let posCount = 0;
  let negCount = 0;

  for (const item of rawValues) {
    if (item.value === 0) continue;
    if (item.value > 0) posCount += 1;
    else negCount += 1;

    if (INCOME_SIGNAL_PATTERNS.some((pat) => pat.test(item.description))) {
      if (item.value > 0) incomePos += 1;
      else incomeNeg += 1;
    }
  }

  if (incomePos > incomeNeg && negCount > 0) {
    return 'negative-is-spend';
  }
  if (incomeNeg > incomePos && posCount > 0) {
    return 'positive-is-spend';
  }

  if (negCount >= posCount) {
    return 'negative-is-spend';
  }
  return 'positive-is-spend';
}

function detectDuplicates(outgoingTxs: RawTransaction[]): DuplicateGroup[] {
  const byMerchant = new Map<string, RawTransaction[]>();
  for (const tx of outgoingTxs) {
    const list = byMerchant.get(tx.merchantKey) ?? [];
    list.push(tx);
    byMerchant.set(tx.merchantKey, list);
  }

  const duplicates: DuplicateGroup[] = [];

  for (const [merchantKey, list] of byMerchant.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort(
      (a, b) => a.date.getTime() - b.date.getTime() || a.rowIndex - b.rowIndex,
    );

    const used = new Set<string>();
    let clusterIdx = 0;

    for (let i = 0; i < sorted.length; i++) {
      const anchor = sorted[i];
      if (used.has(anchor.id)) continue;

      const cluster: RawTransaction[] = [anchor];
      const anchorTime = anchor.date.getTime();

      for (let j = i + 1; j < sorted.length; j++) {
        const cand = sorted[j];
        if (used.has(cand.id)) continue;
        const diffMs = cand.date.getTime() - anchorTime;
        if (diffMs > 48 * MS_PER_HOUR) break;
        if (Math.abs(cand.amount - anchor.amount) <= 0.005) {
          cluster.push(cand);
        }
      }

      if (cluster.length >= 2) {
        cluster.forEach((tx) => used.add(tx.id));
        const totalDiffHours =
          (cluster[cluster.length - 1].date.getTime() - cluster[0].date.getTime()) /
          MS_PER_HOUR;
        duplicates.push({
          id: `dup-${merchantKey}-${cluster[0].dateISO}-${clusterIdx++}`,
          merchantKey,
          merchantName: cluster[0].merchantName,
          amount: round2(anchor.amount),
          excessAmount: round2(anchor.amount * (cluster.length - 1)),
          hoursApart: Math.round(totalDiffHours * 10) / 10,
          transactions: cluster,
        });
      }
    }
  }

  return duplicates.sort(
    (a, b) =>
      b.excessAmount - a.excessAmount ||
      b.transactions[0].dateISO.localeCompare(a.transactions[0].dateISO),
  );
}

function deduplicateGlitchCharges(sortedTxs: RawTransaction[]): RawTransaction[] {
  const deduped: RawTransaction[] = [];
  for (const tx of sortedTxs) {
    const prev = deduped[deduped.length - 1];
    if (
      prev &&
      Math.abs(tx.amount - prev.amount) <= 0.005 &&
      tx.date.getTime() - prev.date.getTime() <= 48 * MS_PER_HOUR
    ) {
      continue;
    }
    deduped.push(tx);
  }
  return deduped;
}

function endsInSubscriptionCents(amount: number): boolean {
  const cents = Math.round((amount - Math.floor(amount)) * 100);
  return (
    cents === 0 ||
    cents === 25 ||
    cents === 49 ||
    cents === 50 ||
    cents === 75 ||
    cents === 95 ||
    cents === 99
  );
}

function countDistinctAmountTiers(amounts: number[]): number {
  const tiers: number[] = [];
  for (const amt of amounts) {
    const matched = tiers.some(
      (t) => Math.abs(amt - t) <= Math.max(0.05, t * 0.02),
    );
    if (!matched) tiers.push(amt);
  }
  return tiers.length;
}

function detectPriceHikeForSubscription(
  merchantKey: string,
  merchantName: string,
  cadence: Cadence,
  dedupedTxs: RawTransaction[],
  allMerchantTxs: RawTransaction[],
): PriceHike | null {
  if (dedupedTxs.length < 2) return null;

  const latestTx = dedupedTxs[dedupedTxs.length - 1];
  const latestAmount = latestTx.amount;

  // Walk backwards across consecutive charges at the current latest price tier
  let firstHikeIndex = dedupedTxs.length - 1;
  while (
    firstHikeIndex > 0 &&
    Math.abs(dedupedTxs[firstHikeIndex - 1].amount - latestAmount) <= 0.01
  ) {
    firstHikeIndex -= 1;
  }

  // All charges are at the same price level — no hike
  if (firstHikeIndex === 0) return null;

  // Immediately preceding distinct price tier before the latest tier
  const previousAmount = dedupedTxs[firstHikeIndex - 1].amount;

  // If the most recent price change was a DROP (latest < previous), do not flag as a hike
  if (previousAmount <= 0 || latestAmount - previousAmount <= 0.01) {
    return null;
  }

  // Guard against temporary promo dips or returning from an earlier higher outlier:
  // latestAmount must be strictly higher than all prior prices before this hike tier
  const maxPriorBeforeHike = Math.max(
    ...dedupedTxs.slice(0, firstHikeIndex).map((t) => t.amount),
  );
  if (latestAmount - maxPriorBeforeHike <= 0.01) {
    return null;
  }

  const deltaAmount = round2(latestAmount - previousAmount);
  const percentIncrease = round2(((latestAmount - previousAmount) / previousAmount) * 100);
  const annualizedExtraCost = round2(deltaAmount * CADENCE_MULTIPLIER[cadence]);

  return {
    merchantKey,
    merchantName,
    cadence,
    previousAmount: round2(previousAmount),
    latestAmount: round2(latestAmount),
    deltaAmount,
    percentIncrease,
    annualizedExtraCost,
    firstHikeDateISO: dedupedTxs[firstHikeIndex].dateISO,
    latestDateISO: latestTx.dateISO,
    transactions: allMerchantTxs,
  };
}

function detectSubscriptionsAndHikes(outgoingTxs: RawTransaction[]): {
  subscriptions: SubscriptionGroup[];
  priceHikes: PriceHike[];
} {
  const byMerchant = new Map<string, RawTransaction[]>();
  for (const tx of outgoingTxs) {
    const list = byMerchant.get(tx.merchantKey) ?? [];
    list.push(tx);
    byMerchant.set(tx.merchantKey, list);
  }

  const subscriptions: SubscriptionGroup[] = [];
  const priceHikes: PriceHike[] = [];

  for (const [merchantKey, list] of byMerchant.entries()) {
    const sorted = [...list].sort(
      (a, b) => a.date.getTime() - b.date.getTime() || a.rowIndex - b.rowIndex,
    );
    const deduped = deduplicateGlitchCharges(sorted);
    const merchantName = sorted[sorted.length - 1].merchantName;

    // Case 1: Single occurrence matching known annual recurring pattern
    if (deduped.length === 1) {
      const tx = deduped[0];
      if (tx.amount >= 10 && ANNUAL_KEYWORD_PATTERN.test(tx.rawDescription)) {
        const annualizedCost = round2(tx.amount);
        subscriptions.push({
          merchantKey,
          merchantName,
          cadence: 'Annual',
          confidence: 'Likely',
          chargeCount: 1,
          latestAmount: round2(tx.amount),
          averageAmount: round2(tx.amount),
          annualizedCost,
          monthlyEquivalent: round2(annualizedCost / 12),
          firstDateISO: tx.dateISO,
          lastDateISO: tx.dateISO,
          medianIntervalDays: 365,
          isZombie: false,
          priceHike: null,
          transactions: sorted,
        });
      }
      continue;
    }

    // Case 2: Multiple occurrences
    const intervals: number[] = [];
    for (let i = 1; i < deduped.length; i++) {
      const days = (deduped[i].date.getTime() - deduped[i - 1].date.getTime()) / MS_PER_DAY;
      if (days > 0) intervals.push(days);
    }
    if (intervals.length === 0) continue;

    const medDays = median(intervals);
    const matchedBand = CADENCE_BANDS.find(
      (b) => medDays >= b.minDays && medDays <= b.maxDays,
    );
    if (!matchedBand) continue;

    // Interval consistency check
    const inBandCount = intervals.filter(
      (d) => d >= matchedBand.toleranceMin && d <= matchedBand.toleranceMax,
    ).length;
    if (inBandCount / intervals.length < 0.6) continue;

    // Amount consistency check (reject erratic spend like groceries/coffee/flights)
    const amounts = deduped.map((t) => t.amount);
    const avgAmt = mean(amounts);
    const cv = avgAmt > 0 ? stdDev(amounts) / avgAmt : 1;
    const minAmt = Math.min(...amounts);
    const maxAmt = Math.max(...amounts);
    const distinctTiers = countDistinctAmountTiers(amounts);

    let adjacentEqual = 0;
    let isMonotonicNonDecreasing = true;
    for (let i = 1; i < amounts.length; i++) {
      if (Math.abs(amounts[i] - amounts[i - 1]) <= Math.max(0.05, amounts[i - 1] * 0.03)) {
        adjacentEqual += 1;
      }
      if (amounts[i] < amounts[i - 1] - 0.01) {
        isMonotonicNonDecreasing = false;
      }
    }
    const adjacentEqualRatio = amounts.length > 1 ? adjacentEqual / (amounts.length - 1) : 1;

    let amountConsistent = false;
    if (deduped.length === 2) {
      const ratio = minAmt > 0 ? maxAmt / minAmt : 99;
      if (ratio <= 1.05) {
        amountConsistent = true;
      } else if (
        amounts[1] > amounts[0] &&
        ratio <= 1.5 &&
        endsInSubscriptionCents(amounts[0]) &&
        endsInSubscriptionCents(amounts[1])
      ) {
        amountConsistent = true;
      }
    } else {
      if (distinctTiers <= 2 && minAmt > 0 && maxAmt / minAmt <= 2.5) {
        amountConsistent = true;
      } else if (
        distinctTiers <= 3 &&
        minAmt > 0 &&
        maxAmt / minAmt <= 2.5 &&
        (isMonotonicNonDecreasing || (adjacentEqualRatio >= 0.5 && cv <= 0.35))
      ) {
        amountConsistent = true;
      } else if (cv <= 0.15) {
        amountConsistent = true;
      }
    }

    if (!amountConsistent) continue;

    const cadence = matchedBand.cadence;
    const confidence: Confidence =
      inBandCount >= 3 && deduped.length >= 4 ? 'Confirmed' : 'Likely';
    const latestAmount = round2(deduped[deduped.length - 1].amount);
    const annualizedCost = round2(latestAmount * CADENCE_MULTIPLIER[cadence]);
    const monthlyEquivalent = round2(annualizedCost / 12);
    const isZombie = latestAmount < 25 && deduped.length >= 4;

    const hike = detectPriceHikeForSubscription(
      merchantKey,
      merchantName,
      cadence,
      deduped,
      sorted,
    );
    if (hike) {
      priceHikes.push(hike);
    }

    subscriptions.push({
      merchantKey,
      merchantName,
      cadence,
      confidence,
      chargeCount: deduped.length,
      latestAmount,
      averageAmount: round2(avgAmt),
      annualizedCost,
      monthlyEquivalent,
      firstDateISO: deduped[0].dateISO,
      lastDateISO: deduped[deduped.length - 1].dateISO,
      medianIntervalDays: Math.round(medDays * 10) / 10,
      isZombie,
      priceHike: hike,
      transactions: sorted,
    });
  }

  subscriptions.sort(
    (a, b) =>
      b.annualizedCost - a.annualizedCost ||
      a.merchantName.localeCompare(b.merchantName),
  );
  priceHikes.sort(
    (a, b) =>
      b.annualizedExtraCost - a.annualizedExtraCost ||
      a.merchantName.localeCompare(b.merchantName),
  );

  return { subscriptions, priceHikes };
}

export function analyzeCsv(
  csvText: string,
  options?: AnalyzeOptions,
): AnalysisResult {
  const warnings: string[] = [];

  if (!csvText || csvText.trim().length === 0) {
    warnings.push('CSV input is empty.');
    return {
      metadata: {
        delimiter: ',',
        totalRawRows: 0,
        skippedBannerRows: 0,
        headerRowIndex: 0,
        headers: [],
        previewRows: [],
        rawGridPreview: [],
        detectedMapping: {
          headerRowIndex: 0,
          dateCol: 0,
          descriptionCol: 1,
          amountMode: 'single',
          amountCol: 2,
          debitCol: null,
          creditCol: null,
          spendSign: 'auto',
        },
        detectedSpendSign: 'negative-is-spend',
        detectedCurrency: options?.currencyOverride ?? 'USD',
        parsedTransactionCount: 0,
        ignoredRowCount: 0,
        dateRangeStart: null,
        dateRangeEnd: null,
      },
      currency: options?.currencyOverride ?? 'USD',
      transactions: [],
      subscriptions: [],
      priceHikes: [],
      duplicates: [],
      merchantGroups: [],
      summary: {
        estimatedAnnualBurn: 0,
        estimatedMonthlyBurn: 0,
        activeSubscriptionCount: 0,
        confirmedSubscriptionCount: 0,
        likelySubscriptionCount: 0,
        zombieSubscriptionCount: 0,
        priceHikeCount: 0,
        totalAnnualizedHikeCost: 0,
        duplicateGroupCount: 0,
        totalDuplicateExcess: 0,
        totalOutgoingSpend: 0,
      },
      warnings,
    };
  }

  const { delimiter, rows, bestHeader } = parseRowsWithBestDelimiter(csvText);

  const override = options?.mappingOverride;
  const effectiveHeaderRowIndex =
    override?.headerRowIndex !== undefined
      ? Math.max(0, Math.min(rows.length - 1, override.headerRowIndex))
      : bestHeader.headerRowIndex;

  const baseDetection =
    effectiveHeaderRowIndex === bestHeader.headerRowIndex
      ? bestHeader.mapping
      : detectColumnsForHeaderRow(rows, effectiveHeaderRowIndex, delimiter).mapping;

  const effectiveMapping: ColumnMapping = {
    headerRowIndex: effectiveHeaderRowIndex,
    dateCol: override?.dateCol ?? baseDetection.dateCol,
    descriptionCol: override?.descriptionCol ?? baseDetection.descriptionCol,
    amountMode: override?.amountMode ?? baseDetection.amountMode,
    amountCol:
      override?.amountMode === 'split'
        ? null
        : override?.amountCol !== undefined
          ? override.amountCol
          : baseDetection.amountCol,
    debitCol:
      override?.amountMode === 'single'
        ? null
        : override?.debitCol !== undefined
          ? override.debitCol
          : baseDetection.debitCol,
    creditCol:
      override?.amountMode === 'single'
        ? null
        : override?.creditCol !== undefined
          ? override.creditCol
          : baseDetection.creditCol,
    spendSign: override?.spendSign ?? baseDetection.spendSign,
  };

  const rawHeaderRow = rows[effectiveHeaderRowIndex] ?? [];
  const maxWidth = Math.max(
    rawHeaderRow.length,
    ...rows
      .slice(effectiveHeaderRowIndex + 1, effectiveHeaderRowIndex + 20)
      .map((r) => r.length),
  );
  const headers: string[] = Array.from({ length: maxWidth }, (_, idx) => {
    const val = (rawHeaderRow[idx] ?? '').trim();
    return val || `Column ${idx + 1}`;
  });

  const dataRowsWithIndex: Array<{ rowIndex: number; row: string[] }> = [];
  for (let i = effectiveHeaderRowIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.every((c) => c.trim() === '')) continue;
    dataRowsWithIndex.push({ rowIndex: i, row });
  }

  // Collect samples for currency & date format detection
  const currencySamples: string[] = [];
  for (let i = 0; i <= effectiveHeaderRowIndex; i++) {
    currencySamples.push(...(rows[i] ?? []));
  }
  const dateSamples: string[] = [];
  for (const { row } of dataRowsWithIndex.slice(0, 100)) {
    const dCell = row[effectiveMapping.dateCol] ?? '';
    if (dCell) dateSamples.push(dCell);
    if (effectiveMapping.amountMode === 'single' && effectiveMapping.amountCol !== null) {
      const aCell = row[effectiveMapping.amountCol] ?? '';
      if (aCell) currencySamples.push(aCell);
    } else {
      if (effectiveMapping.debitCol !== null && row[effectiveMapping.debitCol]) {
        currencySamples.push(row[effectiveMapping.debitCol]);
      }
      if (effectiveMapping.creditCol !== null && row[effectiveMapping.creditCol]) {
        currencySamples.push(row[effectiveMapping.creditCol]);
      }
    }
  }

  const detectedCurrency = detectCurrency(currencySamples);
  const currency: CurrencyCode = options?.currencyOverride ?? detectedCurrency;
  const preferEuropeanDecimal = delimiter === ';' || currency === 'EUR';
  const preferDMY = inferPreferDMY(dateSamples, delimiter, detectedCurrency);

  // First pass: extract raw values so we can determine spend sign convention accurately
  interface StagedRow {
    rowIndex: number;
    date: Date;
    rawDate: string;
    rawDescription: string;
    rawAmount: string;
    signedValue: number | null;
    splitOutgoing: boolean | null;
    splitAmount: number | null;
  }

  const staged: StagedRow[] = [];
  let ignoredRowCount = 0;

  for (const { rowIndex, row } of dataRowsWithIndex) {
    const rawDate = (row[effectiveMapping.dateCol] ?? '').trim();
    const rawDescription = (row[effectiveMapping.descriptionCol] ?? '').trim();
    const date = parseFlexibleDate(rawDate, preferDMY);

    if (!date || !rawDescription || isSummaryOrBalanceRow(rawDescription)) {
      ignoredRowCount += 1;
      continue;
    }

    if (effectiveMapping.amountMode === 'single') {
      const rawAmount =
        effectiveMapping.amountCol !== null
          ? (row[effectiveMapping.amountCol] ?? '').trim()
          : '';
      const val = parseAmountValue(rawAmount, preferEuropeanDecimal);
      if (val === null || val === 0) {
        ignoredRowCount += 1;
        continue;
      }
      staged.push({
        rowIndex,
        date,
        rawDate,
        rawDescription,
        rawAmount,
        signedValue: val,
        splitOutgoing: null,
        splitAmount: null,
      });
    } else {
      const rawDebit =
        effectiveMapping.debitCol !== null
          ? (row[effectiveMapping.debitCol] ?? '').trim()
          : '';
      const rawCredit =
        effectiveMapping.creditCol !== null
          ? (row[effectiveMapping.creditCol] ?? '').trim()
          : '';
      const debitVal = parseAmountValue(rawDebit, preferEuropeanDecimal);
      const creditVal = parseAmountValue(rawCredit, preferEuropeanDecimal);

      const absDebit = debitVal !== null ? Math.abs(debitVal) : 0;
      const absCredit = creditVal !== null ? Math.abs(creditVal) : 0;
      const netOutgoing = absDebit - absCredit;

      if (netOutgoing > 0.005) {
        staged.push({
          rowIndex,
          date,
          rawDate,
          rawDescription,
          rawAmount: absCredit > 0 ? `${rawDebit} / ${rawCredit}` : rawDebit,
          signedValue: debitVal,
          splitOutgoing: true,
          splitAmount: round2(netOutgoing),
        });
      } else if (netOutgoing < -0.005) {
        staged.push({
          rowIndex,
          date,
          rawDate,
          rawDescription,
          rawAmount: absDebit > 0 ? `${rawDebit} / ${rawCredit}` : rawCredit,
          signedValue: creditVal,
          splitOutgoing: false,
          splitAmount: round2(Math.abs(netOutgoing)),
        });
      } else {
        ignoredRowCount += 1;
      }
    }
  }

  const autoSpendSign: 'negative-is-spend' | 'positive-is-spend' =
    effectiveMapping.amountMode === 'single'
      ? detectSpendSignConvention(
          staged.map((s) => ({
            value: s.signedValue ?? 0,
            description: s.rawDescription,
          })),
        )
      : staged.some((s) => s.splitOutgoing && (s.signedValue ?? 0) < 0)
        ? 'negative-is-spend'
        : 'positive-is-spend';

  const resolvedSpendSign: 'negative-is-spend' | 'positive-is-spend' =
    effectiveMapping.spendSign === 'auto'
      ? autoSpendSign
      : effectiveMapping.spendSign;

  const transactions: RawTransaction[] = staged.map((s, idx) => {
    const isOutgoing =
      effectiveMapping.amountMode === 'split'
        ? Boolean(s.splitOutgoing)
        : resolvedSpendSign === 'negative-is-spend'
          ? (s.signedValue ?? 0) < 0
          : (s.signedValue ?? 0) > 0;

    const amount = round2(
      effectiveMapping.amountMode === 'split'
        ? (s.splitAmount ?? 0)
        : Math.abs(s.signedValue ?? 0),
    );

    const isIgnoredTransferOrIncome =
      !isOutgoing || isIgnoredTransferOrIncomeDesc(s.rawDescription);

    const { merchantKey, merchantName } = normalizeMerchant(s.rawDescription);

    return {
      id: `tx-${s.rowIndex}-${idx}`,
      rowIndex: s.rowIndex,
      date: s.date,
      dateISO: toISODate(s.date),
      rawDate: s.rawDate,
      rawDescription: s.rawDescription,
      rawAmount: s.rawAmount,
      amount,
      isOutgoing,
      isIgnoredTransferOrIncome,
      merchantKey,
      merchantName,
    };
  });

  transactions.sort(
    (a, b) => a.date.getTime() - b.date.getTime() || a.rowIndex - b.rowIndex,
  );

  if (transactions.length === 0) {
    warnings.push(
      'No valid transactions could be parsed. Open Map Columns to verify the header row and column assignments.',
    );
  }

  const eligibleOutgoing = transactions.filter(
    (tx) => tx.isOutgoing && !tx.isIgnoredTransferOrIncome && tx.amount > 0,
  );

  const duplicates = detectDuplicates(eligibleOutgoing);
  const { subscriptions, priceHikes } = detectSubscriptionsAndHikes(eligibleOutgoing);

  const subByKey = new Map(subscriptions.map((s) => [s.merchantKey, s]));
  const hikeKeys = new Set(priceHikes.map((h) => h.merchantKey));
  const dupKeys = new Set(duplicates.map((d) => d.merchantKey));

  const merchantMap = new Map<string, RawTransaction[]>();
  for (const tx of eligibleOutgoing) {
    const list = merchantMap.get(tx.merchantKey) ?? [];
    list.push(tx);
    merchantMap.set(tx.merchantKey, list);
  }

  const merchantGroups: MerchantGroup[] = Array.from(merchantMap.entries())
    .map(([merchantKey, list]) => {
      const sorted = [...list].sort(
        (a, b) => a.date.getTime() - b.date.getTime() || a.rowIndex - b.rowIndex,
      );
      const totalSpend = round2(sorted.reduce((sum, t) => sum + t.amount, 0));
      const sub = subByKey.get(merchantKey) ?? null;
      return {
        merchantKey,
        merchantName: sorted[sorted.length - 1].merchantName,
        chargeCount: sorted.length,
        totalSpend,
        averageAmount: round2(totalSpend / sorted.length),
        firstDateISO: sorted[0].dateISO,
        lastDateISO: sorted[sorted.length - 1].dateISO,
        isRecurring: sub !== null,
        cadence: sub ? sub.cadence : null,
        hasPriceHike: hikeKeys.has(merchantKey),
        hasDuplicate: dupKeys.has(merchantKey),
        isZombie: sub ? sub.isZombie : false,
        transactions: sorted,
      };
    })
    .sort((a, b) => b.totalSpend - a.totalSpend || a.merchantName.localeCompare(b.merchantName));

  const estimatedAnnualBurn = round2(
    subscriptions.reduce((sum, s) => sum + s.annualizedCost, 0),
  );
  const estimatedMonthlyBurn = round2(estimatedAnnualBurn / 12);
  const confirmedSubscriptionCount = subscriptions.filter(
    (s) => s.confidence === 'Confirmed',
  ).length;
  const likelySubscriptionCount = subscriptions.length - confirmedSubscriptionCount;
  const zombieSubscriptionCount = subscriptions.filter((s) => s.isZombie).length;
  const totalAnnualizedHikeCost = round2(
    priceHikes.reduce((sum, h) => sum + h.annualizedExtraCost, 0),
  );
  const totalDuplicateExcess = round2(
    duplicates.reduce((sum, d) => sum + d.excessAmount, 0),
  );
  const totalOutgoingSpend = round2(
    eligibleOutgoing.reduce((sum, t) => sum + t.amount, 0),
  );

  const dateRangeStart = transactions.length > 0 ? transactions[0].dateISO : null;
  const dateRangeEnd =
    transactions.length > 0 ? transactions[transactions.length - 1].dateISO : null;

  return {
    metadata: {
      delimiter,
      totalRawRows: rows.length,
      skippedBannerRows: effectiveHeaderRowIndex,
      headerRowIndex: effectiveHeaderRowIndex,
      headers,
      previewRows: dataRowsWithIndex.slice(0, 8).map((d) => d.row),
      rawGridPreview: rows.slice(0, 20),
      detectedMapping: effectiveMapping,
      detectedSpendSign: autoSpendSign,
      detectedCurrency,
      parsedTransactionCount: transactions.length,
      ignoredRowCount,
      dateRangeStart,
      dateRangeEnd,
    },
    currency,
    transactions,
    subscriptions,
    priceHikes,
    duplicates,
    merchantGroups,
    summary: {
      estimatedAnnualBurn,
      estimatedMonthlyBurn,
      activeSubscriptionCount: subscriptions.length,
      confirmedSubscriptionCount,
      likelySubscriptionCount,
      zombieSubscriptionCount,
      priceHikeCount: priceHikes.length,
      totalAnnualizedHikeCost,
      duplicateGroupCount: duplicates.length,
      totalDuplicateExcess,
      totalOutgoingSpend,
    },
    warnings,
  };
}
