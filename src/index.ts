export type TxLabel = 'normal' | 'suspicious';

export interface TxRecord {
  hash: string;
  from: string;
  to?: string;
  method?: string;
  scenario: string;
  groundTruth?: TxLabel;
  notes?: string;
}

export const DATA_TXS = 'data/txs.json';
export const DATA_LABELS = 'data/labels.json';
