export interface SeededRng {
  readonly seed: number;
  next(): number; // [0, 1)
  nextInt(minInclusive: number, maxExclusive: number): number;
  shuffle<T>(items: readonly T[]): T[];
  fork(salt: string): SeededRng;
}

export function hashSeed(input: string | number): number {
  const str = String(input);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class Mulberry32Rng implements SeededRng {
  readonly seed: number;
  private state: number;

  constructor(seedInput: string | number) {
    this.seed = typeof seedInput === 'number' ? seedInput >>> 0 : hashSeed(seedInput);
    this.state = this.seed || 0x9e3779b9;
  }

  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  nextInt(minInclusive: number, maxExclusive: number): number {
    if (maxExclusive <= minInclusive) {
      return minInclusive;
    }
    return minInclusive + Math.floor(this.next() * (maxExclusive - minInclusive));
  }

  shuffle<T>(items: readonly T[]): T[] {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.nextInt(0, i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  fork(salt: string): SeededRng {
    return new Mulberry32Rng(hashSeed(`${this.seed}:${salt}`));
  }
}
