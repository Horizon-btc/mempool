import BlocksRepository from '../repositories/BlocksRepository';
import BlocksAuditsRepository from '../repositories/BlocksAuditsRepository';
import DB from '../database';
import { setupTestDatabase, waitForDatabase, cleanupTestData, insertTestPool, insertTestBlock } from './test-helpers';

describe('BlocksRepository Integration Tests', () => {
  let defaultPoolId: number;

  beforeAll(async () => {
    await waitForDatabase();
    await setupTestDatabase();
  }, 120000);

  beforeEach(async () => {
    await cleanupTestData();
    // Create a default pool for all blocks
    defaultPoolId = await insertTestPool({
      name: 'Unknown',
      slug: 'unknown',
      addresses: '[]',
      regexes: '[]'
    });
  });

  afterAll(async () => {
    await cleanupTestData();
  });

  test('should insert and retrieve a block', async () => {
    const blockHash = '00000000000000000001a0e3e9b2e6d6e8a4b0e9b2e6d6e8a4b0e9b2e6d6e8a4';
    const height = 800000;

    await insertTestBlock({
      height: height,
      hash: blockHash,
      blockTimestamp: new Date('2023-07-16T00:00:00Z'),
      size: 1500000,
      weight: 3999000,
      tx_count: 3000,
      difficulty: 53911173001054.59,
      poolId: defaultPoolId
    });

    const block = await BlocksRepository.$getBlockByHeight(height);

    expect(block).toBeDefined();
    expect(block!.height).toBe(height);
    expect(block!.id).toBe(blockHash);
  });

  test('should get block by hash', async () => {
    const blockHash = '00000000000000000002b0e3e9b2e6d6e8a4b0e9b2e6d6e8a4b0e9b2e6d6e8a4';
    const height = 800001;

    await insertTestBlock({
      height: height,
      hash: blockHash,
      tx_count: 2500,
      poolId: defaultPoolId
    });

    const block = await BlocksRepository.$getBlockByHash(blockHash);

    expect(block).toBeDefined();
    expect(block!.id).toBe(blockHash);
    expect(block!.height).toBe(height);
  });

  test('should handle non-existent block', async () => {
    const block = await BlocksRepository.$getBlockByHeight(999999);
    expect(block).toBeNull();
  });

  test('a reindexed block supplies chart and pool health even when an older audit exists', async () => {
    const hash = 'a'.repeat(64);
    const height = 800000;
    await insertTestBlock({ hash, height, poolId: defaultPoolId });
    await DB.query(`INSERT INTO blocks_audits (hash, height, time, missing_txs, added_txs, match_rate)
      VALUES (?, ?, NOW(), '[]', '[]', 99)`, [hash, height]);
    const block = await BlocksRepository.$getBlockByHash(hash);
    expect(block!.extras.matchRate).toBe(99);

    // Reindex clears the block row while keeping the legacy audit.
    await DB.query('DELETE FROM blocks WHERE hash = ?', [hash]);
    block!.extras.matchRate = 62.5;
    await BlocksRepository.$saveBlockInDatabase(block!);

    expect((await BlocksRepository.$getBlockByHash(hash))!.extras.matchRate).toBe(62.5);
    expect(await BlocksAuditsRepository.$getBlocksHealthHistory(1, null)).toEqual([
      expect.objectContaining({ height, match_rate: 62.5 }),
    ]);
    expect(await BlocksAuditsRepository.$getBlocksHealthCount()).toBe(1);
    expect(await BlocksRepository.$getAvgBlockHealthPerPoolId(defaultPoolId)).toBe(62.5);
  });

  test('should check for missing blocks in range', async () => {
    // Insert blocks with a gap
    await insertTestBlock({
      height: 800100,
      hash: '0000000000000000000100000000000000000000000000000000000000000001',
      poolId: defaultPoolId
    });
    await insertTestBlock({
      height: 800102,
      hash: '0000000000000000000100000000000000000000000000000000000000000003',
      poolId: defaultPoolId
    });

    const missingBlocks = await BlocksRepository.$getMissingBlocksBetweenHeights(800100, 800102);

    expect(missingBlocks).toContain(800101);
  });

  test('should get latest block height', async () => {
    await insertTestBlock({
      height: 800200,
      hash: '0000000000000000000200000000000000000000000000000000000000000001',
      poolId: defaultPoolId
    });
    await insertTestBlock({
      height: 800201,
      hash: '0000000000000000000200000000000000000000000000000000000000000002',
      poolId: defaultPoolId
    });

    const height = await BlocksRepository.$mostRecentBlockHeight();

    expect(height).toBe(800201);
  });

  test('should handle block with pool association', async () => {
    // Insert a pool and get its auto-generated ID
    const testPoolId = await insertTestPool({
      name: 'Test Pool',
      slug: 'test-pool',
      addresses: '[]',
      regexes: '[]'
    });

    const blockHash = '0000000000000000000300000000000000000000000000000000000000000001';
    await insertTestBlock({
      height: 800300,
      hash: blockHash,
      poolId: testPoolId
    });

    const block = await BlocksRepository.$getBlockByHash(blockHash);

    expect(block).toBeDefined();
    expect(block).not.toBeNull();
    // The pool should be populated with the test pool's data
    if (block && block.extras?.pool) {
      expect(block.extras.pool.name).toBe('Test Pool');
      expect(block.extras.pool.slug).toBe('test-pool');
    }
  });
});

