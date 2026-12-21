export type CurrencyCode = 'USD' | 'GBP' | 'EUR' | 'INR';

export type CurrencySymbol = '$' | '£' | '€' | '₹';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: CurrencySymbol;
  label: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  USD: { code: 'USD', symbol: '$', label: 'US Dollar ($)' },
  GBP: { code: 'GBP', symbol: '£', label: 'British Pound (£)' },
  EUR: { code: 'EUR', symbol: '€', label: 'Euro (€)' },
  INR: { code: 'INR', symbol: '₹', label: 'Indian Rupee (₹)' },
};

export type AmountMode = 'single' | 'split';

export type SpendSignConvention = 'auto' | 'negative-is-spend' | 'positive-is-spend';

export interface ColumnMapping {
  headerRowIndex: number;
  dateCol: number;
  descriptionCol: number;
  amountMode: AmountMode;
  amountCol: number | null;
  debitCol: number | null;
  creditCol: number | null;
  spendSign: SpendSignConvention;
}

export interface AnalyzeOptions {
  mappingOverride?: Partial<ColumnMapping>;
  currencyOverride?: CurrencyCode;
}

export interface RawTransaction {
  id: string;
  rowIndex: number;
  date: Date;
  dateISO: string;
  rawDate: string;
  rawDescription: string;
  rawAmount: string;
  amount: number;
  isOutgoing: boolean;
  isIgnoredTransferOrIncome: boolean;
  merchantKey: string;
  merchantName: string;
}

export type Cadence = 'Weekly' | 'Bi-weekly' | 'Monthly' | 'Quarterly' | 'Annual';

export type Confidence = 'Confirmed' | 'Likely';

export interface PriceHike {
  merchantKey: string;
  merchantName: string;
  cadence: Cadence;
  previousAmount: number;
  latestAmount: number;
  deltaAmount: number;
  percentIncrease: number;
  annualizedExtraCost: number;
  firstHikeDateISO: string;
  latestDateISO: string;
  transactions: RawTransaction[];
}

export interface SubscriptionGroup {
  merchantKey: string;
  merchantName: string;
  cadence: Cadence;
  confidence: Confidence;
  chargeCount: number;
  latestAmount: number;
  averageAmount: number;
  annualizedCost: number;
  monthlyEquivalent: number;
  firstDateISO: string;
  lastDateISO: string;
  medianIntervalDays: number;
  isZombie: boolean;
  priceHike: PriceHike | null;
  transactions: RawTransaction[];
}

export interface DuplicateGroup {
  id: string;
  merchantKey: string;
  merchantName: string;
  amount: number;
  excessAmount: number;
  hoursApart: number;
  transactions: RawTransaction[];
}

export interface MerchantGroup {
  merchantKey: string;
  merchantName: string;
  chargeCount: number;
  totalSpend: number;
  averageAmount: number;
  firstDateISO: string;
  lastDateISO: string;
  isRecurring: boolean;
  cadence: Cadence | null;
  hasPriceHike: boolean;
  hasDuplicate: boolean;
  isZombie: boolean;
  transactions: RawTransaction[];
}

export interface CsvParseMetadata {
  delimiter: string;
  totalRawRows: number;
  skippedBannerRows: number;
  headerRowIndex: number;
  headers: string[];
  previewRows: string[][];
  rawGridPreview: string[][];
  detectedMapping: ColumnMapping;
  detectedSpendSign: 'negative-is-spend' | 'positive-is-spend';
  detectedCurrency: CurrencyCode;
  parsedTransactionCount: number;
  ignoredRowCount: number;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
}

export interface AnalysisSummary {
  estimatedAnnualBurn: number;
  estimatedMonthlyBurn: number;
  activeSubscriptionCount: number;
  confirmedSubscriptionCount: number;
  likelySubscriptionCount: number;
  zombieSubscriptionCount: number;
  priceHikeCount: number;
  totalAnnualizedHikeCost: number;
  duplicateGroupCount: number;
  totalDuplicateExcess: number;
  totalOutgoingSpend: number;
}

export interface AnalysisResult {
  metadata: CsvParseMetadata;
  currency: CurrencyCode;
  transactions: RawTransaction[];
  subscriptions: SubscriptionGroup[];
  priceHikes: PriceHike[];
  duplicates: DuplicateGroup[];
  merchantGroups: MerchantGroup[];
  summary: AnalysisSummary;
  warnings: string[];
}
