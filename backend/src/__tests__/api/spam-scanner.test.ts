jest.mock('../../api/bitcoin/bitcoin-api-factory', () => ({ __esModule: true, default: {} }));

import { IEsploraApi } from '../../api/bitcoin/esplora-api.interface';
import { scanBlockForSpam } from '../../api/spam-scanner';

const opReturn: IEsploraApi.Vout = {
  scriptpubkey: '6a0161',
  scriptpubkey_asm: 'OP_RETURN OP_PUSHBYTES_1 61',
  scriptpubkey_type: 'op_return',
  value: 0,
};
const paddedScriptHash: IEsploraApi.Vout = {
  scriptpubkey: '00200003616263' + '00'.repeat(27),
  scriptpubkey_asm: '',
  scriptpubkey_type: 'v0_p2wsh',
  value: 1000,
};

function makeTx(txid: string, weight: number, vout: IEsploraApi.Vout[], isCoinbase = false): IEsploraApi.Transaction {
  return {
    txid,
    weight,
    vout,
    version: 2,
    locktime: 0,
    size: weight / 4,
    fee: 1000,
    status: { confirmed: true, block_height: 900000 },
    vin: [{
      txid: 'parent',
      vout: 0,
      is_coinbase: isCoinbase,
      scriptsig: '',
      scriptsig_asm: '',
      inner_redeemscript_asm: '',
      inner_witnessscript_asm: '',
      sequence: 0xffffffff,
      witness: [],
      prevout: null,
    }],
  };
}

describe('scanBlockForSpam', () => {
  test('reports all matching reasons and counts each transaction weight once', () => {
    const coinbase = makeTx('coinbase', 400, [opReturn], true);
    const flagged = makeTx('flagged', 800, [opReturn, paddedScriptHash]);
    const payment = makeTx('payment', 400, [{ ...paddedScriptHash, scriptpubkey: '0020' + 'ff'.repeat(32) }]);

    expect(scanBlockForSpam([coinbase, flagged, payment])).toEqual({
      transactionWeight: 1600,
      flaggedWeight: 800,
      flaggedWeightPercent: 50,
      flaggedTransactions: [{ txid: 'flagged', weight: 800, reasons: ['op_return', 'fake_scripthash'] }],
    });
    expect(flagged).not.toHaveProperty('spam');
    expect(flagged).not.toHaveProperty('flags');
  });

  test('handles a two-item witness with no prevout and a 65-byte first item', () => {
    const tx = makeTx('payment', 800, [paddedScriptHash]);
    tx.vin[0].witness = ['01'.repeat(65), '51'];

    expect(scanBlockForSpam([tx]).flaggedTransactions).toEqual([
      { txid: 'payment', weight: 800, reasons: ['fake_scripthash'] },
    ]);
  });
});
