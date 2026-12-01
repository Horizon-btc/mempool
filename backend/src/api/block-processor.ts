import config from '../config';
import {
  BlockExtended,
  BlockSummary,
  PoolTag,
  MempoolTransactionExtended,
  CpfpSummary,
  TemplateAlgorithm,
} from '../mempool.interfaces';
import { IEsploraApi } from './bitcoin/esplora-api.interface';
import { Acceleration } from './services/acceleration';
import { calculateGoodBlockCpfp, calculateClusterMempoolBlockCpfp, calculateFastBlockCpfp, BlockCpfpData } from './cpfp';
import mempoolBlocks from './mempool-blocks';
import blocks from './blocks';
import transactionUtils from './transaction-utils';
import { Common } from './common';

export interface BlockProcessingResult {
  cpfpSummary: CpfpSummary;
  blockExtended: BlockExtended;
  blockSummary: BlockSummary;
}

const CM_ACTIVATION_HEIGHT: { [network: string]: number } = {
  'mainnet': 940000,
  'testnet': 4860000,
  'testnet4': 125000,
  'signet': 294000,
  'regtest': 0,
};

class BlockProcessor {

  /** @asyncUnsafe */
  public async $processNewBlock(
    block: IEsploraApi.Block,
    transactions: MempoolTransactionExtended[],
    pool: PoolTag,
    accelerations: Record<string, Acceleration>
  ): Promise<BlockProcessingResult> {
    const poolAccelerations = Object.values(accelerations)
      .filter(a => a.pools.includes(pool.uniqueId))
      .map(a => ({ txid: a.txid, max_bid: a.feeDelta }));

    const { cpfpSummary } = detectTemplateAlgorithm(
      block.height,
      transactions,
      poolAccelerations
    );
    const blockExtended = await blocks.$getBlockExtended(block, cpfpSummary.transactions, pool);
    const blockSummary = blocks.summarizeBlockTransactions(block.id, block.height, cpfpSummary.transactions);

    if (blockExtended.extras) {
      const mBlocks = mempoolBlocks.getMempoolBlocksWithTransactions();
      if (mBlocks?.length && mBlocks[0].transactions) {
        blockExtended.extras.similarity = Common.getSimilarity(mBlocks[0], transactions);
      }
    }

    return {
      cpfpSummary,
      blockExtended,
      blockSummary,
    };
  }
}

function saveCpfpDataToTransactions(transactions: MempoolTransactionExtended[], cpfpData: BlockCpfpData): void {
  for (const tx of transactions) {
    if (cpfpData.txs[tx.txid]) {
      Object.assign(tx, cpfpData.txs[tx.txid]);
    }
  }
}

export function saveCpfpDataToCpfpSummary(transactions: MempoolTransactionExtended[], cpfpData: BlockCpfpData): CpfpSummary {
  saveCpfpDataToTransactions(transactions, cpfpData);
  return {
    transactions,
    clusters: cpfpData.clusters,
    version: cpfpData.version,
  };
}

/**
 *
 * @param height
 * @param blockTransactions
 * @param poolAccelerations
 * @param fast
 *
 * saves effective fee rates from detected algorithm to blockTransactions
 */
export function detectTemplateAlgorithm(
  height: number,
  blockTransactions: MempoolTransactionExtended[],
  poolAccelerations: { txid: string; max_bid: number }[],
  fast: boolean = false
): { templateAlgorithm: TemplateAlgorithm; cpfpSummary: CpfpSummary } {

  const legacyCpfpData = fast ? calculateFastBlockCpfp(
    height,
    blockTransactions,
  ) : calculateGoodBlockCpfp(
    height,
    blockTransactions,
    poolAccelerations
  );

  if (!config.MEMPOOL.CLUSTER_MEMPOOL_INDEXING) {
    return {
      templateAlgorithm: TemplateAlgorithm.legacy,
      cpfpSummary: saveCpfpDataToCpfpSummary(blockTransactions, legacyCpfpData),
    };
  }

  const network = config.MEMPOOL.NETWORK || 'mainnet';
  const activationHeight = CM_ACTIVATION_HEIGHT[network] ?? Infinity;

  if (height < activationHeight) {
    return {
      templateAlgorithm: TemplateAlgorithm.legacy,
      cpfpSummary: saveCpfpDataToCpfpSummary(blockTransactions, legacyCpfpData),
    };
  }

  const clusterCpfpData = calculateClusterMempoolBlockCpfp(
    height,
    blockTransactions,
    poolAccelerations
  );

  const clusterTxs = blockTransactions.map(tx => ({ txid: tx.txid, rate: clusterCpfpData.txs[tx.txid].effectiveFeePerVsize ?? tx.effectiveFeePerVsize }));
  const legacyTxs = blockTransactions.map(tx => ({ txid: tx.txid, rate: legacyCpfpData.txs[tx.txid].effectiveFeePerVsize ?? tx.effectiveFeePerVsize }));
  const clusterPrioritization = transactionUtils.identifyPrioritizedTransactions(clusterTxs, 'rate');
  const legacyPrioritization = transactionUtils.identifyPrioritizedTransactions(legacyTxs, 'rate');

  const clusterCount = clusterPrioritization.prioritized.length + clusterPrioritization.deprioritized.length;
  const legacyCount = legacyPrioritization.prioritized.length + legacyPrioritization.deprioritized.length;

  if (clusterCount < legacyCount) {
    saveCpfpDataToTransactions(blockTransactions, clusterCpfpData);
    return {
      templateAlgorithm: TemplateAlgorithm.clusterMempool,
      cpfpSummary: saveCpfpDataToCpfpSummary(blockTransactions, clusterCpfpData),
    };
  } else {
    return {
      templateAlgorithm: TemplateAlgorithm.legacy,
      cpfpSummary: saveCpfpDataToCpfpSummary(blockTransactions, legacyCpfpData),
    };
  }
}

export default new BlockProcessor();
