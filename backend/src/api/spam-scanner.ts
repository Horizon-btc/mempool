import { TransactionFlags } from '../mempool.interfaces';
import { IEsploraApi } from './bitcoin/esplora-api.interface';
import { Common } from './common';
import transactionUtils from './transaction-utils';

const spamFlags = {
  op_return: TransactionFlags.op_return,
  fake_pubkey: TransactionFlags.fake_pubkey,
  inscription: TransactionFlags.inscription,
  fake_scripthash: TransactionFlags.fake_scripthash,
  annex: TransactionFlags.annex,
  opnet: TransactionFlags.opnet,
};
type SpamReason = keyof typeof spamFlags;
const detectors = Object.entries(spamFlags) as [SpamReason, bigint][];

interface FlaggedTransaction {
  txid: string;
  weight: number;
  reasons: SpamReason[];
}

export interface BlockSpamScan {
  transactionWeight: number;
  flaggedWeight: number;
  flaggedWeightPercent: number;
  flaggedTransactions: FlaggedTransaction[];
}

export function scanBlockForSpam(transactions: IEsploraApi.Transaction[]): BlockSpamScan {
  const result: BlockSpamScan = { transactionWeight: 0, flaggedWeight: 0, flaggedWeightPercent: 0, flaggedTransactions: [] };
  for (const tx of transactions) {
    result.transactionWeight += tx.weight;
    if (tx.vin[0]?.is_coinbase) {
      continue;
    }

    const flags = BigInt(Common.getTransactionFlags(transactionUtils.extendTransaction(tx), tx.status?.block_height));
    const reasons = detectors.filter(([, flag]) => (flags & flag) !== 0n).map(([reason]) => reason);
    if (reasons.length) {
      result.flaggedWeight += tx.weight;
      result.flaggedTransactions.push({ txid: tx.txid, weight: tx.weight, reasons });
    }
  }
  if (result.transactionWeight) {
    result.flaggedWeightPercent = (100 * result.flaggedWeight) / result.transactionWeight;
  }
  return result;
}
