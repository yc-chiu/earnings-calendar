export type EarningsTime = "bmo" | "amc" | "" | string;

export interface EarningsRow {
  date: string;
  symbol: string;
  name?: string;
  eps?: number | null;
  epsEstimated?: number | null;
  revenue?: number | null;
  revenueEstimated?: number | null;
  time?: EarningsTime;
  fiscalDateEnding?: string;
}

export type EarningsByDate = Map<string, EarningsRow[]>;
