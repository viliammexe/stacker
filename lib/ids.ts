/**
 * ULID generation (PLAN.md §8 specifies ULID primary keys).
 *
 * Implemented here rather than pulled from npm: it is ~30 lines, and every
 * dependency has to survive the Workers runtime, which has no Node crypto
 * shims unless we ask for them. `crypto.getRandomValues` is available on
 * Workers, Node 18+, and browsers alike.
 *
 * A ULID is 26 chars of Crockford base32: 10 chars of millisecond timestamp
 * followed by 16 chars of randomness. Lexicographic sort == chronological
 * sort, which is why it beats a UUIDv4 as a SQLite primary key.
 */

const ENCODING = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base32, no I/L/O/U
const ENCODING_LEN = ENCODING.length;
const TIME_LEN = 10;
const RANDOM_LEN = 16;

/** Max value encodable in 10 base32 chars: 2^48 - 1 (year 10889). */
const MAX_TIME = 281474976710655;

function encodeTime(now: number): string {
  if (!Number.isInteger(now) || now < 0 || now > MAX_TIME) {
    throw new RangeError(`ULID timestamp out of range: ${now}`);
  }
  let out = "";
  let remaining = now;
  for (let i = 0; i < TIME_LEN; i++) {
    out = ENCODING[remaining % ENCODING_LEN] + out;
    remaining = Math.floor(remaining / ENCODING_LEN);
  }
  return out;
}

function encodeRandom(): string {
  const bytes = new Uint8Array(RANDOM_LEN);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < RANDOM_LEN; i++) {
    // Modulo 32 of a byte is uniform (256 is a multiple of 32), so no bias.
    out += ENCODING[bytes[i]! % ENCODING_LEN];
  }
  return out;
}

/** Generate a ULID. Pass `seedTime` only in tests. */
export function ulid(seedTime: number = Date.now()): string {
  return encodeTime(seedTime) + encodeRandom();
}

const ULID_RE = new RegExp(`^[${ENCODING}]{${TIME_LEN + RANDOM_LEN}}$`);

export function isUlid(value: string): boolean {
  return ULID_RE.test(value);
}

/** Milliseconds encoded in a ULID's timestamp prefix. */
export function ulidTime(id: string): number {
  if (!isUlid(id)) throw new TypeError(`Not a ULID: ${id}`);
  let time = 0;
  for (let i = 0; i < TIME_LEN; i++) {
    time = time * ENCODING_LEN + ENCODING.indexOf(id[i]!);
  }
  return time;
}
