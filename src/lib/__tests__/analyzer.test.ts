import { describe, expect, it } from 'vitest';
import {
  analyzeCsv,
  detectCurrency,
  formatCurrency,
  normalizeMerchant,
  parseFlexibleDate,
} from '../analyzer';
import { DEMO_CSV_TEXT, DEMO_STATEMENT_NAME } from '../demoData';
import { generateCancelListCsv, generateCancelListMarkdown } from '../export';

describe('parseFlexibleDate', () => {
  it('parses ISO, US MDY, UK/EU DMY, and alphanumeric dates accurately', () => {
    expect(parseFlexibleDate('2025-03-14')?.toISOString().slice(0, 10)).toBe('2025-03-14');
    expect(parseFlexibleDate('03/14/2025', false)?.toISOString().slice(0, 10)).toBe('2025-03-14');
    expect(parseFlexibleDate('14/03/2025', true)?.toISOString().slice(0, 10)).toBe('2025-03-14');
    expect(parseFlexibleDate('14-Mar-2025')?.toISOString().slice(0, 10)).toBe('2025-03-14');
    expect(parseFlexibleDate('Mar 14, 2025')?.toISOString().slice(0, 10)).toBe('2025-03-14');
    expect(parseFlexibleDate('05/06/2025', false)?.toISOString().slice(0, 10)).toBe('2025-05-06');
    expect(parseFlexibleDate('05/06/2025', true)?.toISOString().slice(0, 10)).toBe('2025-06-05');
    expect(parseFlexibleDate('not-a-date')).toBeNull();
  });
});

describe('detectCurrency & formatCurrency', () => {
  it('detects USD, GBP, EUR, INR from symbols and codes', () => {
    expect(detectCurrency(['Amount ($)', '-$15.49'])).toBe('USD');
    expect(detectCurrency(['Amount (GBP)', '-£9.99'])).toBe('GBP');
    expect(detectCurrency(['Betrag EUR', '-14,99 €'])).toBe('EUR');
    expect(detectCurrency(['Amount (INR)', '₹499.00'])).toBe('INR');
    expect(detectCurrency(['Withdrawal Rs. 649.00'])).toBe('INR');
    expect(detectCurrency(['10.00', '20.00'])).toBe('USD');
  });

  it('formats positive and negative amounts cleanly with currency symbols', () => {
    expect(formatCurrency(1234.5, 'USD')).toBe('$1,234.50');
    expect(formatCurrency(-15.49, 'GBP')).toBe('-£15.49');
    expect(formatCurrency(19.99, 'EUR')).toBe('€19.99');
    expect(formatCurrency(499, 'INR')).toBe('₹499.00');
  });
});

describe('normalizeMerchant', () => {
  it('clusters messy Netflix variants into the exact same merchantKey and clean name', () => {
    const a = normalizeMerchant('NETFLIX.COM 866-579-7172 CA');
    const b = normalizeMerchant('NETFLIX.COM LOS GATOS');
    const c = normalizeMerchant('RECURRING DEBIT CARD NETFLIX.COM 866-579-7172 CA');
    const d = normalizeMerchant('UPI/NETFLIX/412345678901/UPI');

    expect(a).toEqual({ merchantKey: 'netflix', merchantName: 'Netflix' });
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    expect(d).toEqual(a);
  });

  it('strips processor prefixes, store numbers, phones, cities, and guards against over-stripping', () => {
    expect(normalizeMerchant('PAYPAL *SPOTIFY USA 402-935-7733')).toEqual({
      merchantKey: 'spotify',
      merchantName: 'Spotify',
    });
    expect(normalizeMerchant('SPOTIFY USA NEW YORK NY')).toEqual({
      merchantKey: 'spotify',
      merchantName: 'Spotify',
    });
    expect(normalizeMerchant('SQ *BLUE BOTTLE COFFEE SAN FRANCISCO CA')).toEqual({
      merchantKey: 'blue-bottle-coffee',
      merchantName: 'Blue Bottle Coffee',
    });
    expect(normalizeMerchant('TST* SWEETGREEN #042 NEW YORK NY')).toEqual({
      merchantKey: 'sweetgreen',
      merchantName: 'Sweetgreen',
    });
    expect(normalizeMerchant('GOOGLE *CLOUD STORAGE MOUNTAIN VIEW CA')).toEqual({
      merchantKey: 'cloud-storage',
      merchantName: 'Cloud Storage',
    });
    // Guard against over-stripping APPLE.COM/BILL and AMZN MKTP
    expect(normalizeMerchant('APPLE.COM/BILL 866-712-7753 CA')).toEqual({
      merchantKey: 'apple',
      merchantName: 'Apple',
    });
    expect(normalizeMerchant('AMZN MKTP US*2K9L4M1P0 SEATTLE WA')).toEqual({
      merchantKey: 'amazon',
      merchantName: 'Amazon',
    });
    expect(normalizeMerchant('AMAZON PRIME MEMBERSHIP RENEWAL SEATTLE WA')).toEqual({
      merchantKey: 'amazon-prime',
      merchantName: 'Amazon Prime',
    });
  });
});

describe('Universal Bank CSV Parser', () => {
  it('skips up to 15 leading bank metadata/banner rows automatically', () => {
    const banners = Array.from({ length: 12 }, (_, i) => `Bank Metadata Line ${i + 1}`);
    const csv = [
      ...banners,
      'Date,Description,Amount',
      '2025-01-10,NETFLIX.COM 866-579-7172 CA,-15.49',
      '2025-02-10,NETFLIX.COM LOS GATOS,-15.49',
      '2025-03-10,NETFLIX.COM 866-579-7172 CA,-15.49',
      '2025-04-10,NETFLIX.COM LOS GATOS,-15.49',
    ].join('\n');

    const res = analyzeCsv(csv);
    expect(res.metadata.skippedBannerRows).toBe(12);
    expect(res.metadata.headerRowIndex).toBe(12);
    expect(res.metadata.parsedTransactionCount).toBe(4);
    expect(res.subscriptions).toHaveLength(1);
    expect(res.subscriptions[0].merchantKey).toBe('netflix');
    expect(res.subscriptions[0].confidence).toBe('Confirmed');
  });

  it('parses semicolon-delimited European CSVs with comma decimals, DMY dates, and EUR detection', () => {
    const csv = [
      'Kontoauszug;Zeitraum: 01.01.2025 - 30.04.2025',
      'Buchungstag;Verwendungszweck;Betrag (EUR)',
      '15/01/2025;SPOTIFY AB STOCKHOLM;-10,99 €',
      '15/02/2025;SPOTIFY AB STOCKHOLM;-10,99 €',
      '15/03/2025;SPOTIFY AB STOCKHOLM;-10,99 €',
      '15/04/2025;SPOTIFY AB STOCKHOLM;-10,99 €',
    ].join('\n');

    const res = analyzeCsv(csv);
    expect(res.metadata.delimiter).toBe(';');
    expect(res.metadata.detectedCurrency).toBe('EUR');
    expect(res.currency).toBe('EUR');
    expect(res.subscriptions).toHaveLength(1);
    expect(res.subscriptions[0].latestAmount).toBe(10.99);
    expect(res.subscriptions[0].cadence).toBe('Monthly');
    expect(res.subscriptions[0].firstDateISO).toBe('2025-01-15');
    expect(res.subscriptions[0].lastDateISO).toBe('2025-04-15');
  });

  it('parses tab-delimited CSVs with GBP currency and accounting parentheses', () => {
    const csv = [
      'Date\tMerchant\tAmount (GBP)',
      '10-Jan-2025\tNOTION.SO\t(£8.00)',
      '10-Feb-2025\tNOTION.SO\t(£8.00)',
      '10-Mar-2025\tNOTION.SO\t(£8.00)',
      '10-Apr-2025\tNOTION.SO\t(£8.00)',
    ].join('\n');

    const res = analyzeCsv(csv);
    expect(res.metadata.delimiter).toBe('\t');
    expect(res.currency).toBe('GBP');
    expect(res.subscriptions).toHaveLength(1);
    expect(res.subscriptions[0].latestAmount).toBe(8);
    expect(res.subscriptions[0].isZombie).toBe(true);
  });

  it('parses split Debit/Credit columns accurately and ignores deposits/credits', () => {
    const csv = [
      'Date,Particulars,Withdrawal,Deposit,Balance',
      '05/01/2025,UPI/NETFLIX/1111222233/PAY,₹649.00,,50000.00',
      '05/02/2025,UPI/NETFLIX/2222333344/PAY,₹649.00,,49351.00',
      '05/03/2025,UPI/NETFLIX/3333444455/PAY,₹649.00,,48702.00',
      '05/04/2025,UPI/NETFLIX/4444555566/PAY,₹649.00,,48053.00',
      '01/02/2025,ACME SALARY CREDIT,,₹120000.00,168053.00',
      '01/03/2025,ACME SALARY CREDIT,,₹120000.00,288053.00',
    ].join('\n');

    const res = analyzeCsv(csv);
    expect(res.metadata.detectedMapping.amountMode).toBe('split');
    expect(res.metadata.detectedMapping.debitCol).toBe(2);
    expect(res.metadata.detectedMapping.creditCol).toBe(3);
    expect(res.currency).toBe('INR');
    expect(res.subscriptions).toHaveLength(1);
    expect(res.subscriptions[0].merchantName).toBe('Netflix');
    expect(res.subscriptions[0].latestAmount).toBe(649);
    // INR 649 >= 25 so not zombie
    expect(res.subscriptions[0].isZombie).toBe(false);
  });

  it('handles positive-is-spend credit card statements and ignores negative payments', () => {
    const csv = [
      'Date,Description,Amount',
      '2025-01-05,GITHUB.COM SAN FRANCISCO CA,10.00',
      '2025-02-05,GITHUB.COM SAN FRANCISCO CA,10.00',
      '2025-03-05,GITHUB.COM SAN FRANCISCO CA,10.00',
      '2025-04-05,GITHUB.COM SAN FRANCISCO CA,10.00',
      '2025-01-25,PAYMENT THANK YOU,-500.00',
      '2025-02-25,PAYMENT THANK YOU,-420.00',
    ].join('\n');

    const res = analyzeCsv(csv);
    expect(res.metadata.detectedSpendSign).toBe('positive-is-spend');
    expect(res.subscriptions).toHaveLength(1);
    expect(res.subscriptions[0].merchantName).toBe('GitHub');
    expect(res.subscriptions[0].annualizedCost).toBe(120);
  });

  it('supports manual column-mapping override and currency override', () => {
    const csv = [
      'Ignore this title',
      'ColA,ColB,ColC,ColD',
      'ref1,2025-01-02,19.00,FIGMA.COM',
      'ref2,2025-02-02,19.00,FIGMA.COM',
      'ref3,2025-03-02,19.00,FIGMA.COM',
      'ref4,2025-04-02,19.00,FIGMA.COM',
    ].join('\n');

    const res = analyzeCsv(csv, {
      currencyOverride: 'EUR',
      mappingOverride: {
        headerRowIndex: 1,
        dateCol: 1,
        amountMode: 'single',
        amountCol: 2,
        descriptionCol: 3,
        spendSign: 'positive-is-spend',
      },
    });

    expect(res.currency).toBe('EUR');
    expect(res.metadata.headerRowIndex).toBe(1);
    expect(res.subscriptions).toHaveLength(1);
    expect(res.subscriptions[0].merchantName).toBe('Figma');
    expect(res.subscriptions[0].latestAmount).toBe(19);
  });
});

describe('Cadence, Price Hike, Duplicate, and Zombie Detection', () => {
  it('detects Weekly, Bi-weekly, Monthly, Quarterly, and Annual cadences + confidence levels', () => {
    const csv = [
      'Date,Description,Amount',
      // Weekly (4 charges -> Confirmed, x52)
      '2025-01-01,WEEKLY MEAL BOX,-12.00',
      '2025-01-08,WEEKLY MEAL BOX,-12.00',
      '2025-01-15,WEEKLY MEAL BOX,-12.00',
      '2025-01-22,WEEKLY MEAL BOX,-12.00',
      // Bi-weekly (3 charges -> Likely, x26)
      '2025-01-02,BIWEEKLY LAUNDRY,-20.00',
      '2025-01-16,BIWEEKLY LAUNDRY,-20.00',
      '2025-01-30,BIWEEKLY LAUNDRY,-20.00',
      // Quarterly (4 charges -> Confirmed, x4)
      '2025-01-05,QUARTERLY BOX,-45.00',
      '2025-04-05,QUARTERLY BOX,-45.00',
      '2025-07-05,QUARTERLY BOX,-45.00',
      '2025-10-05,QUARTERLY BOX,-45.00',
      // Annual (2 charges 365d apart -> Likely, x1)
      '2024-05-10,1PASSWORD.COM,-35.88',
      '2025-05-10,1PASSWORD.COM,-35.88',
    ].join('\n');

    const res = analyzeCsv(csv);
    const byKey = new Map(res.subscriptions.map((s) => [s.merchantKey, s]));

    expect(byKey.get('weekly-meal-box')?.cadence).toBe('Weekly');
    expect(byKey.get('weekly-meal-box')?.confidence).toBe('Confirmed');
    expect(byKey.get('weekly-meal-box')?.annualizedCost).toBe(624);
    expect(byKey.get('weekly-meal-box')?.isZombie).toBe(true);

    expect(byKey.get('biweekly-laundry')?.cadence).toBe('Bi-weekly');
    expect(byKey.get('biweekly-laundry')?.confidence).toBe('Likely');
    expect(byKey.get('biweekly-laundry')?.annualizedCost).toBe(520);
    // Only 3 charges, so not zombie
    expect(byKey.get('biweekly-laundry')?.isZombie).toBe(false);

    expect(byKey.get('quarterly-box')?.cadence).toBe('Quarterly');
    expect(byKey.get('quarterly-box')?.confidence).toBe('Confirmed');
    expect(byKey.get('quarterly-box')?.annualizedCost).toBe(180);
    // $45 >= $25, so not zombie
    expect(byKey.get('quarterly-box')?.isZombie).toBe(false);

    expect(byKey.get('1password')?.cadence).toBe('Annual');
    expect(byKey.get('1password')?.confidence).toBe('Likely');
    expect(byKey.get('1password')?.annualizedCost).toBe(35.88);
  });

  it('detects silent price hikes and calculates annualized extra cost accurately', () => {
    const csv = [
      'Date,Description,Amount',
      '2025-01-10,STREAMING PLUS,-15.49',
      '2025-02-10,STREAMING PLUS,-15.49',
      '2025-03-10,STREAMING PLUS,-15.49',
      '2025-04-10,STREAMING PLUS,-17.99',
      '2025-05-10,STREAMING PLUS,-17.99',
      // Temporary promo dip back to normal price should NOT be a hike
      '2025-01-12,STABLE APP,-15.00',
      '2025-02-12,STABLE APP,-10.00',
      '2025-03-12,STABLE APP,-15.00',
      '2025-04-12,STABLE APP,-15.00',
    ].join('\n');

    const res = analyzeCsv(csv);
    expect(res.priceHikes).toHaveLength(1);
    const hike = res.priceHikes[0];
    expect(hike.merchantKey).toBe('streaming-plus');
    expect(hike.previousAmount).toBe(15.49);
    expect(hike.latestAmount).toBe(17.99);
    expect(hike.deltaAmount).toBe(2.5);
    expect(hike.percentIncrease).toBeCloseTo(16.14, 1);
    expect(hike.annualizedExtraCost).toBe(30);
    expect(hike.firstHikeDateISO).toBe('2025-04-10');
  });

  it('flags identical-amount charges within 48h as duplicates, ignores >48h, and keeps cadence intact', () => {
    const csv = [
      'Date,Description,Amount',
      // Monthly subscription WITH an accidental 24h duplicate in Feb
      '2025-01-10,ACME SAAS,-29.00',
      '2025-02-10,ACME SAAS,-29.00',
      '2025-02-11,ACME SAAS,-29.00',
      '2025-03-10,ACME SAAS,-29.00',
      '2025-04-10,ACME SAAS,-29.00',
      // Same amount 72h apart -> NOT a duplicate
      '2025-05-01,LOCAL CAFE,-6.50',
      '2025-05-04,LOCAL CAFE,-6.50',
      // Different amount 24h apart -> NOT a duplicate
      '2025-06-01,CORNER DELI,-12.00',
      '2025-06-02,CORNER DELI,-14.50',
    ].join('\n');

    const res = analyzeCsv(csv);
    expect(res.duplicates).toHaveLength(1);
    expect(res.duplicates[0].merchantKey).toBe('acme-saas');
    expect(res.duplicates[0].amount).toBe(29);
    expect(res.duplicates[0].excessAmount).toBe(29);
    expect(res.duplicates[0].hoursApart).toBe(24);

    // Deduplication ensures ACME SAAS is still cleanly detected as Monthly (4 cycles)
    expect(res.subscriptions).toHaveLength(1);
    expect(res.subscriptions[0].merchantKey).toBe('acme-saas');
    expect(res.subscriptions[0].cadence).toBe('Monthly');
    expect(res.subscriptions[0].chargeCount).toBe(4);
    expect(res.subscriptions[0].confidence).toBe('Confirmed');
  });
});

describe('Demo Dataset Validation & Export Utilities', () => {
  it('analyzes DEMO_CSV_TEXT with exact expected KPIs and zero false positives', () => {
    expect(DEMO_STATEMENT_NAME).toBeTruthy();
    const res = analyzeCsv(DEMO_CSV_TEXT);

    // 2 banner rows skipped + 1 header + 110 transaction rows
    expect(res.metadata.skippedBannerRows).toBe(2);
    expect(res.metadata.parsedTransactionCount).toBe(110);
    expect(res.currency).toBe('USD');
    expect(res.warnings).toHaveLength(0);

    // 7 monthly + 1 annual = 8 active recurring subscriptions
    expect(res.summary.activeSubscriptionCount).toBe(8);
    expect(res.summary.confirmedSubscriptionCount).toBe(7);
    expect(res.summary.likelySubscriptionCount).toBe(1);

    const subKeys = res.subscriptions.map((s) => s.merchantKey).sort();
    expect(subKeys).toEqual([
      'adobe-creative-cloud',
      'amazon-prime',
      'cloud-storage',
      'equinox-fitness',
      'netflix',
      'nytimes',
      'openai-chatgpt',
      'spotify',
    ]);

    const monthlySubs = res.subscriptions.filter((s) => s.cadence === 'Monthly');
    const annualSubs = res.subscriptions.filter((s) => s.cadence === 'Annual');
    expect(monthlySubs).toHaveLength(7);
    expect(annualSubs).toHaveLength(1);
    expect(annualSubs[0].merchantKey).toBe('amazon-prime');

    // Verify 0 false positives on groceries, coffee, restaurants, rideshare, flights, retail
    const falsePositiveKeys = [
      'trader-joes',
      'whole-foods',
      'blue-bottle-coffee',
      'starbucks',
      'sweetgreen',
      'uber',
      'delta-air-lines',
      'united-airlines',
      'amazon',
      'osteria-mozza',
    ];
    for (const key of falsePositiveKeys) {
      expect(subKeys).not.toContain(key);
    }

    // 2 silent price hikes: Netflix ($15.49 -> $17.99) & Cloud Storage ($9.99 -> $12.99)
    expect(res.summary.priceHikeCount).toBe(2);
    const netflixHike = res.priceHikes.find((h) => h.merchantKey === 'netflix');
    const cloudHike = res.priceHikes.find((h) => h.merchantKey === 'cloud-storage');
    expect(netflixHike).toBeDefined();
    expect(netflixHike?.previousAmount).toBe(15.49);
    expect(netflixHike?.latestAmount).toBe(17.99);
    expect(netflixHike?.percentIncrease).toBeCloseTo(16.14, 1);
    expect(netflixHike?.annualizedExtraCost).toBe(30);

    expect(cloudHike).toBeDefined();
    expect(cloudHike?.previousAmount).toBe(9.99);
    expect(cloudHike?.latestAmount).toBe(12.99);
    expect(cloudHike?.percentIncrease).toBeCloseTo(30.03, 1);
    expect(cloudHike?.annualizedExtraCost).toBe(36);
    expect(res.summary.totalAnnualizedHikeCost).toBe(66);

    // 1 duplicate group: Osteria Mozza $64.50 within 24h
    expect(res.summary.duplicateGroupCount).toBe(1);
    expect(res.duplicates[0].merchantKey).toBe('osteria-mozza');
    expect(res.duplicates[0].excessAmount).toBe(64.5);
    expect(res.duplicates[0].hoursApart).toBe(24);

    // 5 zombie subscriptions (< $25 billed 4+ times)
    expect(res.summary.zombieSubscriptionCount).toBe(5);

    // Export utilities produce valid Markdown and CSV
    const selected = res.subscriptions.slice(0, 2);
    const md = generateCancelListMarkdown(selected, res.currency);
    expect(md).toContain('# SubXray Cancel Checklist');
    expect(md).toContain(`**Subscriptions Selected:** 2`);
    expect(md).toContain(selected[0].merchantName);

    const csvOut = generateCancelListCsv(selected, res.currency);
    const csvLines = csvOut.split('\n');
    expect(csvLines).toHaveLength(3);
    expect(csvLines[0]).toContain('Merchant,Cadence,Confidence');
  });
});

describe('Adversarial Edge Cases & Regression Suite', () => {
  it('ignores trailing balance and summary rows without dropping real merchants', () => {
    const csv = [
      'Date,Description,Amount',
      '2025-01-01,Opening Balance,"($5,000.00)"',
      '2025-01-10,NETFLIX.COM,-15.49',
      '2025-01-15,TOTAL WINE & MORE,-42.00',
      '2025-01-20,NEW BALANCE #42 BOSTON MA,-110.00',
      '2025-02-10,NETFLIX.COM,-15.49',
      '2025-03-10,NETFLIX.COM,-15.49',
      '2025-04-10,NETFLIX.COM,-15.49',
      '2025-04-30,Ending Balance,"($1,234.56)"',
      '2025-04-30,TOTAL DEBITS,-1999.99',
      '2025-04-30,Closing Balance,-1234.56',
      '2025-04-30,Beginning Balance,-5000.00',
      '2025-04-30,Statement Total,-1999.99',
      '2025-04-30,Total Withdrawals,-1999.99',
      '2025-04-30,Subtotal,-1999.99',
      '2025-04-30,Balance Forward,-1234.56',
    ].join('\n');

    const res = analyzeCsv(csv);
    expect(res.metadata.parsedTransactionCount).toBe(6);
    expect(res.metadata.ignoredRowCount).toBe(9);
    const merchantKeys = res.merchantGroups.map((m) => m.merchantKey);
    expect(merchantKeys).toContain('netflix');
    expect(merchantKeys).toContain('total-wine-more');
    expect(merchantKeys).toContain('new-balance');
    expect(merchantKeys).not.toContain('ending-balance');
    expect(merchantKeys).not.toContain('total-debits');
    expect(res.summary.totalOutgoingSpend).toBeCloseTo(15.49 * 4 + 42 + 110, 2);
  });

  it('parses European dot-thousands numbers without decimal comma accurately', () => {
    const csv = [
      'Datum;Beschreibung;Betrag (EUR)',
      '10/01/2025;OFFICE RENT BERLIN;-1.250 €',
      '10/02/2025;OFFICE RENT BERLIN;-1.250 €',
      '10/03/2025;OFFICE RENT BERLIN;-1.250 €',
      '10/04/2025;OFFICE RENT BERLIN;-1.250 €',
      '15/04/2025;PROPERTY WIRE;-1.250.000 €',
      '20/04/2025;HARDWARE STORE;-1.234,56 €',
    ].join('\n');

    const res = analyzeCsv(csv);
    expect(res.currency).toBe('EUR');
    const rent = res.subscriptions.find((s) => s.merchantKey === 'office-rent-berlin');
    expect(rent?.latestAmount).toBe(1250);
    const wire = res.merchantGroups.find((m) => m.merchantKey === 'property-wire');
    expect(wire?.totalSpend).toBe(1250000);
    const hardware = res.merchantGroups.find((m) => m.merchantKey === 'hardware-store');
    expect(hardware?.totalSpend).toBe(1234.56);
  });

  it('computes net amount when split Debit and Credit columns are both populated', () => {
    const csv = [
      'Date,Description,Debit,Credit',
      '2025-01-05,ACME CLOUD,-15.00,0.00',
      '2025-02-05,ACME CLOUD,15.00,-',
      '2025-03-05,ACME CLOUD,15.00,',
      '2025-04-05,ACME CLOUD,15.00,0.00',
      '2025-04-10,WASH ENTRY,50.00,50.00',
      '2025-04-12,NET CREDIT ENTRY,10.00,100.00',
      '2025-04-15,NET DEBIT ENTRY,100.00,10.00',
    ].join('\n');

    const res = analyzeCsv(csv);
    expect(res.subscriptions).toHaveLength(1);
    expect(res.subscriptions[0].latestAmount).toBe(15);

    const wash = res.transactions.find((t) => t.rawDescription === 'WASH ENTRY');
    expect(wash).toBeUndefined();

    const netCredit = res.transactions.find((t) => t.rawDescription === 'NET CREDIT ENTRY');
    expect(netCredit?.isOutgoing).toBe(false);
    expect(netCredit?.amount).toBe(90);

    const netDebit = res.transactions.find((t) => t.rawDescription === 'NET DEBIT ENTRY');
    expect(netDebit?.isOutgoing).toBe(true);
    expect(netDebit?.amount).toBe(90);
    expect(res.summary.totalOutgoingSpend).toBe(150);
  });

  it('does not flag a price hike after a price drop, high outlier, or temporary promo dip', () => {
    const csv = [
      'Date,Description,Amount',
      // Price went up then dropped ($15 -> $20 -> $20 -> $17): NOT an active price hike
      '2025-01-05,DROPPED APP,-15.00',
      '2025-02-05,DROPPED APP,-20.00',
      '2025-03-05,DROPPED APP,-20.00',
      '2025-04-05,DROPPED APP,-17.00',
      // Initial high outlier then normal ($25 -> $15 -> $15 -> $15): NOT a hike
      '2025-01-06,SETUP APP,-25.00',
      '2025-02-06,SETUP APP,-15.00',
      '2025-03-06,SETUP APP,-15.00',
      '2025-04-06,SETUP APP,-15.00',
      // 3-charge temporary promo dip ($15 -> $10 -> $15): NOT a hike
      '2025-01-07,PROMO APP,-15.00',
      '2025-02-07,PROMO APP,-10.00',
      '2025-03-07,PROMO APP,-15.00',
      // Genuine multi-step hike ($10 -> $12 -> $15 -> $15): Hike $12 -> $15 starting 2025-03-08
      '2025-01-08,CLIMBING APP,-10.00',
      '2025-02-08,CLIMBING APP,-12.00',
      '2025-03-08,CLIMBING APP,-15.00',
      '2025-04-08,CLIMBING APP,-15.00',
    ].join('\n');

    const res = analyzeCsv(csv);
    expect(res.subscriptions.some((s) => s.merchantKey === 'dropped-app')).toBe(true);
    expect(res.subscriptions.some((s) => s.merchantKey === 'setup-app')).toBe(true);
    expect(res.subscriptions.some((s) => s.merchantKey === 'promo-app')).toBe(true);
    expect(res.priceHikes).toHaveLength(1);
    expect(res.priceHikes[0].merchantKey).toBe('climbing-app');
    expect(res.priceHikes[0].previousAmount).toBe(12);
    expect(res.priceHikes[0].latestAmount).toBe(15);
    expect(res.priceHikes[0].firstHikeDateISO).toBe('2025-03-08');
  });

  it('prevents transitive >48h duplicate chaining while still grouping 3 identical charges within 48h', () => {
    const csv = [
      'Date,Description,Amount',
      // Every-2-day coffee should NOT chain into an 8-day (192h) duplicate cluster
      '2025-02-01,DAILY COFFEE,-5.00',
      '2025-02-03,DAILY COFFEE,-5.00',
      '2025-02-05,DAILY COFFEE,-5.00',
      '2025-02-07,DAILY COFFEE,-5.00',
      '2025-02-09,DAILY COFFEE,-5.00',
      // 3 identical charges within 24h using ISO timestamps -> 1 duplicate group of 3
      '2026-01-15T10:00:00Z,TRIPLE GLITCH,-19.99',
      '2026-01-15T14:32:00Z,TRIPLE GLITCH,-19.99',
      '2026-01-16T10:00:00Z,TRIPLE GLITCH,-19.99',
    ].join('\n');

    const res = analyzeCsv(csv);
    for (const dup of res.duplicates) {
      expect(dup.hoursApart).toBeLessThanOrEqual(48);
    }
    const triple = res.duplicates.find((d) => d.merchantKey === 'triple-glitch');
    expect(triple).toBeDefined();
    expect(triple?.transactions).toHaveLength(3);
    expect(triple?.excessAmount).toBeCloseTo(39.98, 2);
    expect(triple?.hoursApart).toBe(24);
  });

  it('preserves auto-detected metadata.detectedSpendSign when spendSign is manually overridden', () => {
    const csv = [
      'Date,Description,Amount',
      '2025-01-10,NETFLIX.COM,-15.49',
      '2025-02-10,NETFLIX.COM,-15.49',
      '2025-03-10,NETFLIX.COM,-15.49',
      '2025-04-10,NETFLIX.COM,-15.49',
    ].join('\n');

    const res = analyzeCsv(csv, {
      mappingOverride: { spendSign: 'positive-is-spend' },
    });
    expect(res.metadata.detectedSpendSign).toBe('negative-is-spend');
    expect(res.metadata.detectedMapping.spendSign).toBe('positive-is-spend');
    expect(res.summary.totalOutgoingSpend).toBe(0);
  });

  it('handles UTF-8 BOM, CRLF, quoted commas, reverse-chronological order, and 2-digit/ISO dates', () => {
    const csv =
      '\uFEFF' +
      [
        'Date,Description,Amount',
        // Newest-first (Chase/Amex style) with 2-digit years and quoted commas
        '04/15/26,"Netflix, Inc.","($17.99)"',
        '03/15/26,"Netflix, Inc.","($17.99)"',
        '02/15/26,"Netflix, Inc.","($15.49)"',
        '01/15/26,"Netflix, Inc.","($15.49)"',
        '15-Jan-26,"Gym, Club","$1,234.56"',
      ].join('\r\n');

    const res = analyzeCsv(csv);
    expect(res.metadata.headerRowIndex).toBe(0);
    expect(res.subscriptions).toHaveLength(1);
    const sub = res.subscriptions[0];
    expect(sub.merchantName).toBe('Netflix');
    expect(sub.firstDateISO).toBe('2026-01-15');
    expect(sub.lastDateISO).toBe('2026-04-15');
    expect(sub.priceHike?.previousAmount).toBe(15.49);
    expect(sub.priceHike?.latestAmount).toBe(17.99);
    expect(sub.priceHike?.firstHikeDateISO).toBe('2026-03-15');
  });

  it('handles empty, header-only, and malformed CSV inputs gracefully with warnings', () => {
    const empty = analyzeCsv('');
    expect(empty.transactions).toHaveLength(0);
    expect(empty.warnings.length).toBeGreaterThan(0);

    const headerOnly = analyzeCsv('Date,Description,Amount\n');
    expect(headerOnly.transactions).toHaveLength(0);
    expect(headerOnly.warnings.length).toBeGreaterThan(0);

    const malformed = analyzeCsv('not a valid csv\njust random words\nno dates or amounts');
    expect(malformed.transactions).toHaveLength(0);
    expect(malformed.warnings.length).toBeGreaterThan(0);
  });

  it('neutralizes CSV formula injection in generateCancelListCsv while preserving quotes and numbers', () => {
    const baseSub = analyzeCsv(DEMO_CSV_TEXT).subscriptions[0];
    const maliciousSubs = [
      { ...baseSub, merchantName: '=SUM(A1:A10)' },
      { ...baseSub, merchantName: '+cmd|calc' },
      { ...baseSub, merchantName: '-evil, "quoted"' },
      { ...baseSub, merchantName: '@HYPERLINK("x")' },
      { ...baseSub, merchantName: '\t=1+1' },
    ];

    const csvOut = generateCancelListCsv(maliciousSubs, 'USD');
    const lines = csvOut.split('\n');
    expect(lines[1].startsWith("'=SUM(A1:A10),")).toBe(true);
    expect(lines[2].startsWith("'+cmd|calc,")).toBe(true);
    expect(lines[3].startsWith(`"'-evil, ""quoted""",`)).toBe(true);
    expect(lines[4].startsWith(`"'@HYPERLINK(""x"")",`)).toBe(true);
    expect(lines[5].startsWith("'\t=1+1,")).toBe(true);
  });
});
