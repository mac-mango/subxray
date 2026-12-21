import { formatCurrency } from './analyzer';
import type { CurrencyCode, SubscriptionGroup } from './types';

function escapeCsvField(value: string | number | boolean): string {
  let str = String(value);
  if (
    typeof value === 'string' &&
    /^[=+\-@\t\r]/.test(str) &&
    !/^-?\d+(?:\.\d+)?$/.test(str)
  ) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCancelListMarkdown(
  subs: SubscriptionGroup[],
  currency: CurrencyCode,
): string {
  const totalAnnualSavings = subs.reduce((sum, s) => sum + s.annualizedCost, 0);
  const totalMonthlySavings = totalAnnualSavings / 12;

  const lines: string[] = [
    '# SubXray Cancel Checklist',
    '',
    `- **Subscriptions Selected:** ${subs.length}`,
    `- **Projected Yearly Savings:** ${formatCurrency(totalAnnualSavings, currency)}`,
    `- **Projected Monthly Savings:** ${formatCurrency(totalMonthlySavings, currency)}`,
    '',
  ];

  if (subs.length === 0) {
    lines.push('_No subscriptions selected for cancellation._');
    return lines.join('\n');
  }

  lines.push('## Cancellation List', '');

  for (const sub of subs) {
    const flags: string[] = [];
    if (sub.isZombie) flags.push('Zombie');
    if (sub.priceHike) {
      flags.push(
        `Price Hike: ${formatCurrency(sub.priceHike.previousAmount, currency)} -> ${formatCurrency(sub.priceHike.latestAmount, currency)} (+${sub.priceHike.percentIncrease.toFixed(1)}%)`,
      );
    }
    const flagSuffix = flags.length > 0 ? ` _(${flags.join(' | ')})_` : '';
    lines.push(
      `- [ ] **${sub.merchantName}** — ${sub.cadence} · ${formatCurrency(sub.latestAmount, currency)}/cycle · **${formatCurrency(sub.annualizedCost, currency)}/yr** (last billed ${sub.lastDateISO})${flagSuffix}`,
    );
  }

  lines.push('', '---', '_Generated locally by SubXray. No financial data left your browser._');
  return lines.join('\n');
}

export function generateCancelListCsv(
  subs: SubscriptionGroup[],
  currency: CurrencyCode,
): string {
  const headers = [
    'Merchant',
    'Cadence',
    'Confidence',
    'Latest Amount',
    'Monthly Equivalent',
    'Annualized Savings',
    'Currency',
    'Charge Count',
    'First Billed',
    'Last Billed',
    'Zombie',
    'Price Hike',
  ];

  const rows: string[] = [headers.map(escapeCsvField).join(',')];

  for (const sub of subs) {
    const hikeNote = sub.priceHike
      ? `${formatCurrency(sub.priceHike.previousAmount, currency)} -> ${formatCurrency(sub.priceHike.latestAmount, currency)} (+${sub.priceHike.percentIncrease.toFixed(1)}%)`
      : '';

    const row = [
      sub.merchantName,
      sub.cadence,
      sub.confidence,
      sub.latestAmount.toFixed(2),
      sub.monthlyEquivalent.toFixed(2),
      sub.annualizedCost.toFixed(2),
      currency,
      sub.chargeCount,
      sub.firstDateISO,
      sub.lastDateISO,
      sub.isZombie ? 'Yes' : 'No',
      hikeNote,
    ];
    rows.push(row.map(escapeCsvField).join(','));
  }

  return rows.join('\n');
}

export function triggerClientDownload(
  filename: string,
  content: string,
  mimeType: string,
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
