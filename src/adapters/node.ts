import type { Clock, RandomSource } from '../domain/types';

/**
 * Portable Node.js / On-Premises adapters for running `src/domain/**` outside Cloudflare Workers.
 */
export const nodeClock: Clock = {
  now: () => Math.floor(Date.now() / 1000),
};

export const nodeRandom: RandomSource = {
  bytes: (n: number) => crypto.getRandomValues(new Uint8Array(n)),
};

export interface OnPremConfig {
  origin: string;
  oidcIssuer: string;
  sqlitePath: string;
  jurisdiction: 'eu' | 'on_prem';
}
