const opcodes = {
  OP_FALSE: 0,
  OP_0: 0,
  OP_PUSHDATA1: 76,
  OP_PUSHDATA2: 77,
  OP_PUSHDATA4: 78,
  OP_1NEGATE: 79,
  OP_PUSHNUM_NEG1: 79,
  OP_RESERVED: 80,
  OP_TRUE: 81,
  OP_1: 81,
  OP_2: 82,
  OP_3: 83,
  OP_4: 84,
  OP_5: 85,
  OP_6: 86,
  OP_7: 87,
  OP_8: 88,
  OP_9: 89,
  OP_10: 90,
  OP_11: 91,
  OP_12: 92,
  OP_13: 93,
  OP_14: 94,
  OP_15: 95,
  OP_16: 96,
  OP_PUSHNUM_1: 81,
  OP_PUSHNUM_2: 82,
  OP_PUSHNUM_3: 83,
  OP_PUSHNUM_4: 84,
  OP_PUSHNUM_5: 85,
  OP_PUSHNUM_6: 86,
  OP_PUSHNUM_7: 87,
  OP_PUSHNUM_8: 88,
  OP_PUSHNUM_9: 89,
  OP_PUSHNUM_10: 90,
  OP_PUSHNUM_11: 91,
  OP_PUSHNUM_12: 92,
  OP_PUSHNUM_13: 93,
  OP_PUSHNUM_14: 94,
  OP_PUSHNUM_15: 95,
  OP_PUSHNUM_16: 96,
  OP_NOP: 97,
  OP_VER: 98,
  OP_IF: 99,
  OP_NOTIF: 100,
  OP_VERIF: 101,
  OP_VERNOTIF: 102,
  OP_ELSE: 103,
  OP_ENDIF: 104,
  OP_VERIFY: 105,
  OP_RETURN: 106,
  OP_TOALTSTACK: 107,
  OP_FROMALTSTACK: 108,
  OP_2DROP: 109,
  OP_2DUP: 110,
  OP_3DUP: 111,
  OP_2OVER: 112,
  OP_2ROT: 113,
  OP_2SWAP: 114,
  OP_IFDUP: 115,
  OP_DEPTH: 116,
  OP_DROP: 117,
  OP_DUP: 118,
  OP_NIP: 119,
  OP_OVER: 120,
  OP_PICK: 121,
  OP_ROLL: 122,
  OP_ROT: 123,
  OP_SWAP: 124,
  OP_TUCK: 125,
  OP_CAT: 126,
  OP_SUBSTR: 127,
  OP_LEFT: 128,
  OP_RIGHT: 129,
  OP_SIZE: 130,
  OP_INVERT: 131,
  OP_AND: 132,
  OP_OR: 133,
  OP_XOR: 134,
  OP_EQUAL: 135,
  OP_EQUALVERIFY: 136,
  OP_RESERVED1: 137,
  OP_RESERVED2: 138,
  OP_1ADD: 139,
  OP_1SUB: 140,
  OP_2MUL: 141,
  OP_2DIV: 142,
  OP_NEGATE: 143,
  OP_ABS: 144,
  OP_NOT: 145,
  OP_0NOTEQUAL: 146,
  OP_ADD: 147,
  OP_SUB: 148,
  OP_MUL: 149,
  OP_DIV: 150,
  OP_MOD: 151,
  OP_LSHIFT: 152,
  OP_RSHIFT: 153,
  OP_BOOLAND: 154,
  OP_BOOLOR: 155,
  OP_NUMEQUAL: 156,
  OP_NUMEQUALVERIFY: 157,
  OP_NUMNOTEQUAL: 158,
  OP_LESSTHAN: 159,
  OP_GREATERTHAN: 160,
  OP_LESSTHANOREQUAL: 161,
  OP_GREATERTHANOREQUAL: 162,
  OP_MIN: 163,
  OP_MAX: 164,
  OP_WITHIN: 165,
  OP_RIPEMD160: 166,
  OP_SHA1: 167,
  OP_SHA256: 168,
  OP_HASH160: 169,
  OP_HASH256: 170,
  OP_CODESEPARATOR: 171,
  OP_CHECKSIG: 172,
  OP_CHECKSIGVERIFY: 173,
  OP_CHECKMULTISIG: 174,
  OP_CHECKMULTISIGVERIFY: 175,
  OP_NOP1: 176,
  OP_NOP2: 177,
  OP_CHECKLOCKTIMEVERIFY: 177,
  OP_CLTV: 177,
  OP_NOP3: 178,
  OP_CHECKSEQUENCEVERIFY: 178,
  OP_CSV: 178,
  OP_NOP4: 179,
  OP_NOP5: 180,
  OP_NOP6: 181,
  OP_NOP7: 182,
  OP_NOP8: 183,
  OP_NOP9: 184,
  OP_NOP10: 185,
  OP_CHECKSIGADD: 186,
  OP_PUBKEYHASH: 253,
  OP_PUBKEY: 254,
  OP_INVALIDOPCODE: 255,
};
// add unused opcodes
for (let i = 187; i <= 255; i++) {
  opcodes[`OP_RETURN_${i}`] = i;
}

export { opcodes };

/** extracts m and n from a multisig script (asm), returns nothing if it is not a multisig script */
export function parseMultisigScript(script: string): void | { m: number, n: number } {
  if (!script?.length) {
    return;
  }
  const ops = script.split(' ');
  if (ops.length < 3 || ops.pop() !== 'OP_CHECKMULTISIG') {
    return;
  }
  const opN = ops.pop();
  if (!opN) {
    return;
  }
  if (opN !== 'OP_0' && !opN.startsWith('OP_PUSHNUM_')) {
    return;
  }
  const n = parseInt(opN.match(/[0-9]+/)?.[0] || '', 10);
  if (ops.length < n * 2 + 1) {
    return;
  }
  // pop n public keys
  for (let i = 0; i < n; i++) {
    if (!/^0((2|3)\w{64}|4\w{128})$/.test(ops.pop() || '')) {
      return;
    }
    if (!/^OP_PUSHBYTES_(33|65)$/.test(ops.pop() || '')) {
      return;
    }
  }
  const opM = ops.pop();
  if (!opM) {
    return;
  }
  if (opM !== 'OP_0' && !opM.startsWith('OP_PUSHNUM_')) {
    return;
  }
  const m = parseInt(opM.match(/[0-9]+/)?.[0] || '', 10);

  if (ops.length) {
    return;
  }

  return { m, n };
}

interface ParsedScriptOp {
  op: number;
  data: Uint8Array | null;
}

const BINOHASH_MIN_POOL = 50;
const BINOHASH_MIN_COMMITMENTS = 8;
const BINOHASH_DUMMY_MIN_BYTES = 9;
const BINOHASH_DUMMY_MAX_BYTES = 12;
const BINOHASH_PUZZLE_REACH = 3;
const COMMITMENT_SIZE = 20;
const PQSB_ROUND_LENGTH = 14;
const PQSB_TAIL_RE = /78adabadad/i;
const PQSB_MIN_STRUCTURAL_BYTES = 1000;
const PQSB_MIN_PUSH20 = 20;

const PQ_HASH_OPS = new Set<number>([
  opcodes.OP_RIPEMD160,
  opcodes.OP_SHA1,
  opcodes.OP_SHA256,
  opcodes.OP_HASH160,
  opcodes.OP_HASH256,
]);

function parseScriptOps(bytes: Uint8Array): ParsedScriptOp[] {
  const ops: ParsedScriptOp[] = [];
  let i = 0;
  while (i < bytes.length) {
    const op = bytes[i++];
    if (op > opcodes.OP_0 && op <= opcodes.OP_PUSHDATA4) {
      let length = op;
      if (op === opcodes.OP_PUSHDATA1) {
        if (i + 1 > bytes.length) {
          break;
        }
        length = bytes[i];
        i += 1;
      } else if (op === opcodes.OP_PUSHDATA2) {
        if (i + 2 > bytes.length) {
          break;
        }
        length = bytes[i] | (bytes[i + 1] << 8);
        i += 2;
      } else if (op === opcodes.OP_PUSHDATA4) {
        if (i + 4 > bytes.length) {
          break;
        }
        length = (bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24)) >>> 0;
        i += 4;
      }
      if (i + length > bytes.length) {
        break;
      }
      ops.push({ op, data: bytes.subarray(i, i + length) });
      i += length;
    } else {
      ops.push({ op, data: null });
    }
  }
  return ops;
}

function smallScriptNumber(op: ParsedScriptOp | undefined, maxPushBytes: number): number | null {
  if (!op) {
    return null;
  }
  if (!op.data && op.op >= opcodes.OP_1 && op.op <= opcodes.OP_16) {
    return op.op - opcodes.OP_1 + 1;
  }
  if (!op.data || op.data.length < 1 || op.data.length > maxPushBytes) {
    return null;
  }
  let value = 0;
  for (let i = 0; i < op.data.length; i++) {
    value |= op.data[i] << (8 * i);
  }
  return value;
}

function isDummySignature(op: ParsedScriptOp): boolean {
  const data = op.data;
  return !!data
    && data.length >= BINOHASH_DUMMY_MIN_BYTES
    && data.length <= BINOHASH_DUMMY_MAX_BYTES
    && data[0] === 0x30
    && data[1] === data.length - 3
    && data[2] === 0x02;
}

/** detects Binohash-family post-quantum locks (PQB, QSB, Binohash PoC, and variants) by their structural building blocks */
export function isBinohashScript(hex: string | undefined): boolean {
  if (!hex || hex.length < BINOHASH_MIN_POOL * BINOHASH_DUMMY_MIN_BYTES * 2 || hex.length % 2 !== 0 || hex.startsWith('6a')) {
    return false;
  }
  const ops = parseScriptOps(Buffer.from(hex, 'hex'));

  // 1. Nonce pools: runs of minimal DER dummy signatures (may interleave with 20-byte commitments or OP_1)
  let poolTotal = 0;
  let run = 0;
  for (const op of ops) {
    if (isDummySignature(op)) {
      run++;
    } else if (!(op.data?.length === COMMITMENT_SIZE || (!op.data && op.op === opcodes.OP_1))) {
      if (run >= BINOHASH_MIN_POOL / 2) {
        poolTotal += run;
      }
      run = 0;
    }
  }
  if (run >= BINOHASH_MIN_POOL / 2) {
    poolTotal += run;
  }
  if (poolTotal < BINOHASH_MIN_POOL) {
    return false;
  }

  // 2. Digest rounds: CHECKMULTISIG(VERIFY) over >= 2 keys
  let hasDigestRound = false;
  // 3. Hash commitments: >= 8 `<hash op> EQUALVERIFY`
  let commitments = 0;
  // 4. Puzzle: hash-to-signature or signature-size check
  let hasPuzzle = false;

  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (!op.data && (op.op === opcodes.OP_CHECKMULTISIG || op.op === opcodes.OP_CHECKMULTISIGVERIFY)) {
      const count = smallScriptNumber(ops[i - 1], 1);
      if (count !== null && count >= 2) {
        hasDigestRound = true;
      }
    }
    if (!op.data && PQ_HASH_OPS.has(op.op)) {
      const next = ops[i + 1];
      if (next && !next.data && next.op === opcodes.OP_EQUALVERIFY) {
        commitments++;
      }
      if (!hasPuzzle) {
        for (let k = 1; k <= BINOHASH_PUZZLE_REACH && i + k < ops.length; k++) {
          const target = ops[i + k];
          if (!target.data && (target.op === opcodes.OP_CHECKSIG || target.op === opcodes.OP_CHECKSIGVERIFY)) {
            hasPuzzle = true;
            break;
          }
        }
      }
    }
    if (!hasPuzzle && !op.data && op.op === opcodes.OP_SIZE && !!ops[i + 1]?.data && !ops[i + 2]?.data && ops[i + 2]?.op === opcodes.OP_EQUALVERIFY) {
      hasPuzzle = true;
    }
  }

  return hasDigestRound && commitments >= BINOHASH_MIN_COMMITMENTS && hasPuzzle;
}

const isExactOp = (op: ParsedScriptOp | undefined, code: number): boolean => !!op && !op.data && op.op === code;

/** detects PQSB (Practical Quantum Safe Bitcoin) locks: either the separator-swap round pattern or the structural PQSB shape (P2WSH or bare legacy) */
export function isPqsbScript(hex: string | undefined): boolean {
  if (!hex || hex.length < PQSB_ROUND_LENGTH * 2 || hex.length % 2 !== 0 || hex.startsWith('6a')) {
    return false;
  }
  const hasRoundTail = PQSB_TAIL_RE.test(hex);
  const maybeStructural = hex.length >= PQSB_MIN_STRUCTURAL_BYTES * 2;
  if (!hasRoundTail && !maybeStructural) {
    return false;
  }
  const ops = parseScriptOps(Buffer.from(hex, 'hex'));

  if (hasRoundTail) {
    for (let i = 0; i + PQSB_ROUND_LENGTH <= ops.length; i++) {
      if (
        isExactOp(ops[i], opcodes.OP_OVER)
        && smallScriptNumber(ops[i + 1], 2) !== null
        && isExactOp(ops[i + 2], opcodes.OP_PICK)
        && isExactOp(ops[i + 3], opcodes.OP_CHECKSIGVERIFY)
        && smallScriptNumber(ops[i + 4], 2) !== null
        && isExactOp(ops[i + 5], opcodes.OP_PICK)
        && isExactOp(ops[i + 6], opcodes.OP_SIZE)
        && smallScriptNumber(ops[i + 7], 2) !== null
        && isExactOp(ops[i + 8], opcodes.OP_EQUALVERIFY)
        && isExactOp(ops[i + 9], opcodes.OP_OVER)
        && isExactOp(ops[i + 10], opcodes.OP_CHECKSIGVERIFY)
        && isExactOp(ops[i + 11], opcodes.OP_CODESEPARATOR)
        && isExactOp(ops[i + 12], opcodes.OP_CHECKSIGVERIFY)
        && isExactOp(ops[i + 13], opcodes.OP_CHECKSIGVERIFY)
      ) {
        return true;
      }
    }
  }

  if (maybeStructural) {
    let push20Count = 0;
    let hasCodeSeparator = false;
    let hasSizeCheck = false;
    let hasSigVerify = false;
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (op.data?.length === COMMITMENT_SIZE) {
        push20Count++;
      } else if (!op.data) {
        if (op.op === opcodes.OP_CODESEPARATOR) {
          hasCodeSeparator = true;
        } else if (op.op === opcodes.OP_CHECKSIGVERIFY || op.op === opcodes.OP_CHECKMULTISIGVERIFY) {
          hasSigVerify = true;
        } else if (op.op === opcodes.OP_SIZE && smallScriptNumber(ops[i + 1], 2) !== null && isExactOp(ops[i + 2], opcodes.OP_EQUALVERIFY)) {
          hasSizeCheck = true;
        }
      }
    }
    if (push20Count >= PQSB_MIN_PUSH20 && hasCodeSeparator && hasSizeCheck && hasSigVerify) {
      return true;
    }
  }

  return false;
}

/** detects a post-quantum lock script (Binohash family or PQSB) */
export function isPostQuantumScript(hex: string | undefined): boolean {
  return isBinohashScript(hex) || isPqsbScript(hex);
}

function getLastPushHex(scriptHex: string | undefined): string | undefined {
  if (!scriptHex || scriptHex.length < 2 || scriptHex.length % 2 !== 0) {
    return undefined;
  }
  const ops = parseScriptOps(Buffer.from(scriptHex, 'hex'));
  const last = ops[ops.length - 1];
  return last?.data ? Buffer.from(last.data).toString('hex') : undefined;
}

function getTapscriptLeafHex(witness: string[] | undefined): string | undefined {
  if (!witness || witness.length < 2) {
    return undefined;
  }
  let end = witness.length;
  if (witness[end - 1]?.startsWith('50')) {
    end--;
  }
  if (end < 2) {
    return undefined;
  }
  const controlBlock = witness[end - 1];
  if (!controlBlock || controlBlock.length < 66) {
    return undefined;
  }
  const leafVersion = parseInt(controlBlock.slice(0, 2), 16) & 0xfe;
  if (leafVersion !== 0xc0) {
    return undefined;
  }
  return witness[end - 2];
}

/** detects whether a transaction input spends a post-quantum lock (bare, P2WSH, P2SH-P2WSH, tapscript, or P2SH) */
export function isPostQuantumInput(vin: {
  prevout?: { scriptpubkey?: string; scriptpubkey_type?: string } | null;
  witness?: string[];
  scriptsig?: string;
}): boolean {
  const prevType = vin.prevout?.scriptpubkey_type;
  if (prevType !== 'op_return' && isPostQuantumScript(vin.prevout?.scriptpubkey)) {
    return true;
  }
  if (prevType === 'v0_p2wsh') {
    return isPostQuantumScript(vin.witness?.[vin.witness.length - 1]);
  }
  if (prevType === 'p2sh') {
    if (vin.witness?.length) {
      return !!vin.scriptsig?.startsWith('220020') && isPostQuantumScript(vin.witness[vin.witness.length - 1]);
    }
    return isPostQuantumScript(getLastPushHex(vin.scriptsig));
  }
  if (prevType === 'v1_p2tr') {
    return isPostQuantumScript(getTapscriptLeafHex(vin.witness));
  }
  if (!prevType) {
    if (vin.witness?.length) {
      if (isPostQuantumScript(vin.witness[vin.witness.length - 1])) {
        return true;
      }
      if (isPostQuantumScript(getTapscriptLeafHex(vin.witness))) {
        return true;
      }
    } else if (vin.scriptsig && vin.scriptsig.length >= PQSB_ROUND_LENGTH * 2) {
      return isPostQuantumScript(getLastPushHex(vin.scriptsig));
    }
  }
  return false;
}

/** detects whether a transaction output creates a bare post-quantum lock */
export function isPostQuantumOutput(vout: { scriptpubkey?: string; scriptpubkey_type?: string }): boolean {
  return vout.scriptpubkey_type !== 'op_return' && isPostQuantumScript(vout.scriptpubkey);
}

export function getVarIntLength(n: number): number {
  if (n < 0xfd) {
    return 1;
  } else if (n <= 0xffff) {
    return 3;
  } else if (n <= 0xffffffff) {
    return 5;
  } else {
    return 9;
  }
}

// unproven pubkeys a script may carry before the rest count as data (Bitcoin Knots policy)
const MAX_UNPROVEN_PUBKEYS = 10;
const MAX_PUBKEYS_PER_MULTISIG = 20;
const COMPRESSED_PUBKEY_SIZE = 33;

/**
 * Bytes a script (hex) carries in pubkeys that no signature can prove, ported from Bitcoin Knots.
 *
 * A key in an m-of-n that nothing signs for authorizes nothing, so what it holds is payload rather
 * than a spending condition. Ordinary multisig carries a couple of such keys, hence the tolerance.
 * BPUB publishes files in such keys too, but as 1-of-n witness scripts with n as small as 2, so a
 * single BPUB script usually stays within the tolerance; hasBpubAnchors detects those per transaction.
 *
 * A check proves only the key written directly in front of it, and only when that check runs and its
 * result is kept. Bare OP_CHECKSIGs, checks whose result is dropped, and checks in a branch that
 * cannot run are the decoy from Bitcoin Knots #470: they make the data keys of a following multisig
 * look proven without a signature ever being verified against them. The same key bytes proven once
 * are proven wherever else they occur.
 *
 * @param stack the items that carry the spend's signatures, with the script last: the witness,
 *              or the scriptSig pushes of a P2SH spend
 */
export function unprovenPubkeyBytes(script: string, stack?: string[]): number {
  // a script needs more than MAX_UNPROVEN_PUBKEYS pubkey pushes before anything counts
  if (!script || script.length < (MAX_UNPROVEN_PUBKEYS + 1) * (COMPRESSED_PUBKEY_SIZE + 1) * 2) {
    return 0;
  }
  const size = script.length / 2;
  const byteAt = (i: number): number => parseInt(script.slice(i * 2, i * 2 + 2), 16);

  // every pubkey push, in order, so a key proven once covers every copy of the same bytes
  const occurrences: string[] = [];
  // keys a live check names, in the order the checks appear
  const provenChecks: string[] = [];
  let multisigCredit = 0;
  // the current run of adjacent pubkey pushes and the count that opened it, since only
  // a well-formed <m> <pubkey>*n <n> OP_CHECKMULTISIG credits m
  let runKeys = 0;
  let runOpenedBy = -1;
  // well-formed <m> <pubkey>*n <n> that end a branch, credited when OP_CHECKMULTISIG follows the
  // conditional (unlike Knots, which charges federation scripts whose branches share one
  // OP_CHECKMULTISIG, such as Liquid's former peg-out script)
  let branchCredit = 0;
  // keys in the current push run, which are dropped data rather than pubkeys if a drop balances it
  let pushRunKeys = 0;
  let insideNoop = 0;
  let lastOpcode = opcodes.OP_INVALIDOPCODE;
  let lastCount = -1;
  let lastIsPush = false;
  let lastWasKey = false;
  let lastKeyHex = '';

  // which conditional arms can run. A known-false arm is where a decoy hides its OP_CHECKSIGs;
  // an unknown condition credits both arms, which is what the static count did.
  const frames: { thenLive: boolean | null, inElse: boolean, opaque: boolean }[] = [];
  const regionIsDead = (): boolean => frames.some(frame => frame.opaque
    || (frame.thenLive === false && !frame.inElse)
    || (frame.thenLive === true && frame.inElse));
  // abstract stack, enough to evaluate the constant guards of a decoy (OP_1 OP_NOTIF,
  // OP_DEPTH OP_0NOTEQUAL OP_NOTIF, OP_IF of an empty witness item). null is an unknown value.
  type Item = { truth: boolean | null };
  let lost = false;
  let items: Item[] = [];
  if (stack && stack[stack.length - 1] === script) {
    items = stack.slice(0, -1).map(item => ({ truth: item.length > 0 }));
  } else if (stack) {
    lost = true;
  }
  const pushItem = (truth: boolean | null): void => {
    if (truth === null) {
      lost = true;
      items = [];
      return;
    }
    if (lost) {
      items = [{ truth: null }, { truth }];
      lost = false;
      return;
    }
    items.push({ truth });
  };
  const popItem = (): Item => {
    if (lost || !items.length) {
      lost = true;
      items = [];
      return { truth: null };
    }
    const top = items.pop();
    if (!top || top.truth === null) {
      lost = true;
      items = [];
      return { truth: null };
    }
    return top;
  };

  for (let pc = 0; pc < size;) {
    const opcode = byteAt(pc++);
    let pushSize = 0;
    // the m or n of an m-of-n, which above 16 is a minimal one byte push rather than an OP_N
    let count = -1;
    if (opcode <= opcodes.OP_PUSHDATA4) {
      if (opcode < opcodes.OP_PUSHDATA1) {
        pushSize = opcode;
      } else {
        const width = opcode === opcodes.OP_PUSHDATA1 ? 1 : (opcode === opcodes.OP_PUSHDATA2 ? 2 : 4);
        if (pc + width > size) {
          return 0;
        }
        for (let i = width - 1; i >= 0; i--) {
          pushSize = pushSize * 256 + byteAt(pc + i);
        }
        pc += width;
      }
      if (pc + pushSize > size) {
        // unparsable scripts are all data anyway
        return 0;
      }
      if (opcode === 1 && byteAt(pc) > 16 && byteAt(pc) <= MAX_PUBKEYS_PER_MULTISIG) {
        count = byteAt(pc);
      }
      pc += pushSize;
    } else if (opcode >= opcodes.OP_1 && opcode <= opcodes.OP_16) {
      count = opcode - opcodes.OP_1 + 1;
    }

    const dead = insideNoop > 0 || regionIsDead();
    const keyHex = (opcode <= opcodes.OP_PUSHDATA4 && (pushSize === COMPRESSED_PUBKEY_SIZE || pushSize === 65))
      ? script.slice((pc - pushSize) * 2, pc * 2)
      : '';

    if (insideNoop) {
      // OP_FALSE OP_IF envelopes are inscriptions, not pubkeys
      if (opcode === opcodes.OP_IF || opcode === opcodes.OP_NOTIF) {
        insideNoop++;
      } else if (opcode === opcodes.OP_ENDIF) {
        insideNoop--;
      }
    } else if (opcode === opcodes.OP_IF && lastOpcode === opcodes.OP_FALSE) {
      insideNoop = 1;
    } else if (keyHex) {
      if (!runKeys) {
        runOpenedBy = lastCount;
      }
      runKeys++;
      pushRunKeys++;
      occurrences.push(keyHex);
    } else if (!dead && (opcode === opcodes.OP_DROP || opcode === opcodes.OP_2DROP) && lastIsPush) {
      // a drop that runs spends the pushes as data, which is counted on its own. One that never
      // runs leaves the pushes in the script, so they stay keys.
      for (let i = 0; i < pushRunKeys; i++) {
        occurrences.pop();
      }
      runKeys = 0;
    } else if (opcode === opcodes.OP_CHECKSIG || opcode === opcodes.OP_CHECKSIGVERIFY) {
      // a dropped result cannot fail the script, so an empty signature satisfies it and proves nothing
      const next = pc < size ? byteAt(pc) : -1;
      const discarded = opcode === opcodes.OP_CHECKSIG && (next === opcodes.OP_DROP || next === opcodes.OP_2DROP);
      if (!dead && lastWasKey && !discarded) {
        provenChecks.push(lastKeyHex);
      }
      runKeys = 0;
    } else if (opcode === opcodes.OP_CHECKMULTISIG || opcode === opcodes.OP_CHECKMULTISIGVERIFY) {
      // padding or reordering the keys forfeits the credit. A check in code that does not run
      // verifies nothing, so a multisig there credits no keys either.
      if (!dead && runOpenedBy > 0 && lastCount > 0 && lastCount === runKeys) {
        multisigCredit += runOpenedBy;
      } else if (!dead && lastOpcode === opcodes.OP_ENDIF) {
        multisigCredit += branchCredit;
      }
      branchCredit = 0;
      runKeys = 0;
    } else if ((opcode === opcodes.OP_ELSE || opcode === opcodes.OP_ENDIF) && !dead && runOpenedBy > 0 && lastCount > 0 && lastCount === runKeys) {
      branchCredit += runOpenedBy;
      runKeys = 0;
    } else if (count < 0) {
      // a key count sits on both ends of a multisig, so only other opcodes break the run
      runKeys = 0;
    }

    // the condition is consumed by the opcode itself, which is why a dead arm does not touch the stack
    if (opcode === opcodes.OP_IF || opcode === opcodes.OP_NOTIF) {
      let thenLive: boolean | null = null;
      if (!dead) {
        const condition = popItem();
        thenLive = condition.truth === null ? null : (opcode === opcodes.OP_NOTIF ? !condition.truth : condition.truth);
      }
      frames.push({ thenLive, inElse: false, opaque: dead });
    } else if (opcode === opcodes.OP_ELSE) {
      const frame = frames[frames.length - 1];
      if (frame && !frame.opaque) {
        frame.inElse = true;
      }
    } else if (opcode === opcodes.OP_ENDIF) {
      frames.pop();
    } else if (!dead) {
      if (opcode <= opcodes.OP_PUSHDATA4) {
        pushItem(pushSize > 0);
      } else if (opcode === opcodes.OP_1NEGATE || (opcode >= opcodes.OP_1 && opcode <= opcodes.OP_16)) {
        pushItem(true);
      } else if (opcode === opcodes.OP_DEPTH) {
        pushItem(!lost && items.every(item => item.truth !== null) ? items.length > 0 : null);
      } else if (opcode === opcodes.OP_0NOTEQUAL) {
        const top = popItem();
        pushItem(top.truth);
      } else if (opcode === opcodes.OP_NOT) {
        const top = popItem();
        pushItem(top.truth === null ? null : !top.truth);
      } else if (opcode === opcodes.OP_DROP) {
        popItem();
      } else if (opcode === opcodes.OP_2DROP) {
        popItem();
        popItem();
      } else if (opcode === opcodes.OP_DUP) {
        const top = popItem();
        pushItem(top.truth);
        pushItem(top.truth);
      } else if (opcode === opcodes.OP_2DUP) {
        const b = popItem();
        const a = popItem();
        pushItem(a.truth);
        pushItem(b.truth);
        pushItem(a.truth);
        pushItem(b.truth);
      } else if (opcode === opcodes.OP_SWAP) {
        const b = popItem();
        const a = popItem();
        pushItem(b.truth);
        pushItem(a.truth);
      } else if (opcode === opcodes.OP_CHECKSIG) {
        popItem();
        popItem();
        pushItem(null);
      } else if (opcode === opcodes.OP_CHECKSIGVERIFY) {
        popItem();
        popItem();
      } else if (opcode !== opcodes.OP_NOP && opcode !== opcodes.OP_CHECKLOCKTIMEVERIFY && opcode !== opcodes.OP_CHECKSEQUENCEVERIFY) {
        lost = true;
        items = [];
      }
    }

    const isPush = opcode <= opcodes.OP_16 && opcode !== opcodes.OP_RESERVED;
    if (!isPush) {
      pushRunKeys = 0;
    }
    lastWasKey = !!keyHex && !dead;
    if (lastWasKey) {
      lastKeyHex = keyHex;
    }
    lastOpcode = opcode;
    lastCount = count;
    lastIsPush = isPush;
  }

  // one signature proves one key. Further copies of those bytes carry no new payload, and the
  // threshold of a multisig covers that many of the keys no check named. Checks a decoy added
  // on top of the real signatures never reach here, so they cannot spend this budget.
  let budget = stack ? countSignatures(stack) : Number.POSITIVE_INFINITY;
  const proven = new Set<string>();
  for (const key of provenChecks) {
    if (budget <= 0) {
      break;
    }
    budget--;
    proven.add(key);
  }
  let rest = 0;
  for (const key of occurrences) {
    if (!proven.has(key)) {
      rest++;
    }
  }
  const unproven = Math.max(0, rest - Math.min(multisigCredit, budget));
  // an uncompressed key carries no more payload than a compressed one, since only x is free
  return Math.max(0, unproven - MAX_UNPROVEN_PUBKEYS) * COMPRESSED_PUBKEY_SIZE;
}

// Bitcoin Knots #525 checks the first ten bytes of the reconstructed BPUB stream.
const BPUB_HEADER_PREFIX_SIZE = 10;
const BPUB_MAX_STREAM_SIZE = 4_000_000;

type BpubMultisig = {
  controlKey: string;
  head: string;
  compressedKeys: boolean;
  wideKeys: number;
};

/** Finds 1-of-n multisigs at opcode boundaries, in script order. */
function* bpubMultisigs(script: string): Generator<BpubMultisig> {
  if (!script || script.length % 2 || !/^[0-9a-f]+$/i.test(script)) {
    return;
  }
  script = script.toLowerCase();
  const size = script.length / 2;
  const byteAt = (i: number): number => parseInt(script.slice(i * 2, i * 2 + 2), 16);
  let start = -1;
  let keys = 0;
  let head = '';
  let controlKey = '';
  let compressedKeys = true;
  let directPushes = true;

  for (let pc = 0; pc < size;) {
    const opcode = byteAt(pc++);
    if (opcode > opcodes.OP_0 && opcode <= opcodes.OP_PUSHDATA4) {
      let pushSize = opcode;
      if (opcode >= opcodes.OP_PUSHDATA1) {
        const width = 1 << (opcode - opcodes.OP_PUSHDATA1);
        if (pc + width > size) {
          return;
        }
        pushSize = 0;
        for (let i = width - 1; i >= 0; i--) {
          pushSize = pushSize * 256 + byteAt(pc + i);
        }
        pc += width;
      }
      if (pc + pushSize > size) {
        return;
      }
      if (start >= 0) {
        // The last push is the control key. Only earlier pushes contribute to the header.
        if (head.length < BPUB_HEADER_PREFIX_SIZE * 2 && controlKey.length > 4) {
          head += controlKey.slice(2, Math.min(controlKey.length - 2, 2 + BPUB_HEADER_PREFIX_SIZE * 2 - head.length));
        }
        controlKey = script.slice(pc * 2, (pc + pushSize) * 2);
        compressedKeys = compressedKeys && pushSize === COMPRESSED_PUBKEY_SIZE;
        directPushes = directPushes && opcode === COMPRESSED_PUBKEY_SIZE;
        keys++;
      }
      pc += pushSize;
      continue;
    }

    if (start >= 0 && keys >= 2 && opcode === opcodes.OP_RESERVED + keys && pc < size) {
      const check = byteAt(pc);
      if (check === opcodes.OP_CHECKMULTISIG || check === opcodes.OP_CHECKMULTISIGVERIFY) {
        const compressed = compressedKeys && keys <= 16;
        // The existing key-count heuristic only applies to standalone canonical multisigs.
        const wideKeys = compressed && directPushes && keys >= 3 && start === 0
          && check === opcodes.OP_CHECKMULTISIG && pc + 1 === size ? keys - 1 : 0;
        yield { controlKey, head, compressedKeys: compressed, wideKeys };
      }
    }

    start = opcode === opcodes.OP_1 ? pc - 1 : -1;
    keys = 0;
    head = '';
    controlKey = '';
    compressedKeys = true;
    directPushes = true;
  }
}

function isBpubHeader(head: string): boolean {
  if (head.length < BPUB_HEADER_PREFIX_SIZE * 2) {
    return false;
  }
  const version = parseInt(head.slice(8, 10), 16);
  if (head.startsWith('42505542')) { // ASCII BPUB
    return version === 1;
  }
  // Versions 4 and 5 have a 44-byte body header and a 64-bit uncompressed size.
  // A block-sized stream cannot inflate enough to set the high 32 bits.
  const bodyLength = parseInt(head.slice(0, 8), 16);
  return (version === 4 || version === 5)
    && bodyLength >= 44 && bodyLength <= BPUB_MAX_STREAM_SIZE
    && head.slice(12, 20) === '00000000';
}

function hasBpubHeader(heads: string[]): boolean {
  // Empty heads are omitted by the caller, so each opening reads at most ten fragments.
  for (let start = 0; start < heads.length; start++) {
    let head = '';
    for (let i = start; i < heads.length && head.length < BPUB_HEADER_PREFIX_SIZE * 2; i++) {
      head += heads[i];
    }
    if (isBpubHeader(head)) {
      return true;
    }
  }
  return false;
}

/** Checks BPUB streams grouped by control key, in input and script order. */
export function hasBpubAnchors(scripts: { script: string, signatures: number }[]): boolean {
  const groups = new Map<string, { heads: string[], compressedHeads: string[], wide: number }>();
  for (const { script, signatures } of scripts) {
    for (const anchor of bpubMultisigs(script)) {
      let group = groups.get(anchor.controlKey);
      if (!group) {
        group = { heads: [], compressedHeads: [], wide: 0 };
        groups.set(anchor.controlKey, group);
      }
      if (anchor.head) {
        group.heads.push(anchor.head);
        if (anchor.compressedKeys) {
          group.compressedHeads.push(anchor.head);
        }
      }
      if (signatures <= 1) {
        group.wide += anchor.wideKeys;
      }
    }
  }
  for (const group of groups.values()) {
    if (group.wide > MAX_UNPROVEN_PUBKEYS || hasBpubHeader(group.heads) || hasBpubHeader(group.compressedHeads)) {
      return true;
    }
  }
  return false;
}

/** the number of signature-shaped items (DER plus sighash byte, or BIP340) a spend supplies, script last */
export function countSignatures(stack: string[]): number {
  return stack.slice(0, -1).filter(item => item.length >= 128 && item.length <= 146).length;
}

/**
 * DATUM pools, by slug, that mark the templates they build themselves with a private tag: their
 * own tag repeated where a DATUM coinbase carries the miner's. For these pools that tag is the
 * only sign of a pool-built block, so every other coinbase came through a DATUM gateway, even
 * one whose miner left their own tag empty.
 */
const PRIVATE_TAG_POOLS = ['convoy'];

export function tagsPrivateTemplates(poolSlug: string | undefined): boolean {
  return !!poolSlug && PRIVATE_TAG_POOLS.includes(poolSlug);
}

/** Extracts miner names from a DATUM coinbase transaction, or null when the pool's private tag says it built the template itself */
export function parseDATUMTemplateCreator(coinbaseRaw: string, poolSlug?: string): string[] | null {
  const bytes: number[] = [];
  for (let c = 0; c < coinbaseRaw.length; c += 2) {
      bytes.push(parseInt(coinbaseRaw.slice(c, c + 2), 16));
  }

  // Skip block height
  let tagLengthByte = 1 + bytes[0];

  let tagsLength = bytes[tagLengthByte];
  if (tagsLength == 0x4c) {
    tagLengthByte += 1;
    tagsLength = bytes[tagLengthByte];
  }

  const tagStart = tagLengthByte + 1;
  const tags = bytes.slice(tagStart, tagStart + tagsLength);
  let tagString = String.fromCharCode(...tags);
  tagString = tagString.replace('\x00', '');

  const minerNames = tagString.split('\x0f').map((name) => name.replace(/[^a-zA-Z0-9 {}]/g, ''));

  if (tagsPrivateTemplates(poolSlug) && minerNames.length > 1) {
    const poolTag = minerNames[0].trim();
    if (poolTag.length && minerNames[1].trim() === poolTag) {
      return null;
    }
  }

  return minerNames;
}

/** Extracts miner names from a DMND coinbase transaction */
export function parseDMNDTemplateCreator(coinbaseRaw: string): string[] {
  try {
    if (!coinbaseRaw || coinbaseRaw.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(coinbaseRaw)) {
      return [];
    }

    const bytes = Buffer.from(coinbaseRaw, 'hex');
    const blockHeightLength = bytes[0];
    const tagDelimiterIndex = 1 + blockHeightLength;
    if (bytes.length <= tagDelimiterIndex || bytes[tagDelimiterIndex] !== 0x00) {
      return [];
    }

    const tagStart = tagDelimiterIndex + 1;
    const tagEnd = bytes.indexOf(0x00, tagStart);
    const tags = bytes.subarray(tagStart, tagEnd === -1 ? undefined : tagEnd);
    return tags.toString('utf8').split('/').slice(1, -1);
  } catch {
    return [];
  }
}

/** Detects the Stratum V2 tag `Sv2/pool_tag/miner_tag/` (tags may be empty) right after the block height */
export function isSv2Coinbase(coinbaseRaw: string): boolean {
  if (!coinbaseRaw || coinbaseRaw.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(coinbaseRaw)) {
    return false;
  }
  const bytes = Buffer.from(coinbaseRaw, 'hex');
  // read only the tag's own bytes, so a later push or the extranonce can't supply its separators
  const heightLength = bytes[0] >= opcodes.OP_1 && bytes[0] <= opcodes.OP_16 ? 0 : bytes[0];
  let start = 1 + heightLength + 1;
  let end: number;
  const lead = bytes[start - 1];
  if (lead === 0x00) {
    // DMND puts the tag after a 0x00 delimiter and ends it with another
    const delimiter = bytes.indexOf(0x00, start);
    if (delimiter === -1) {
      return false;
    }
    end = delimiter;
  } else if (lead >= 0x01 && lead <= 0x4b) {
    end = start + lead;
  } else if (lead === 0x4c) {
    start += 1;
    end = start + bytes[start - 1];
  } else {
    return false;
  }
  if (end > bytes.length) {
    return false;
  }
  return /^Sv2\/[^/]*\/[^/]*\//.test(bytes.subarray(start, end).toString('latin1'));
}
