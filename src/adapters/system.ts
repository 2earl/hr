import type { Clock, RandomSource } from '../domain/types';

export const systemClock: Clock = {
  now: () => Math.floor(Date.now() / 1000),
};

export const systemRandom: RandomSource = {
  bytes: (n: number) => crypto.getRandomValues(new Uint8Array(n)),
};
