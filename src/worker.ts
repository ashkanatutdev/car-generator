// Geometry runs off the main thread: Config in, IR + sheets out.
import { CARS } from './cars/index';
import { generate } from './generate';
import type { GenerateArgs, GenerateResult } from './types';

export interface WorkerRequest { id: number; mid: string; args: GenerateArgs }
export type WorkerResponse = { id: number; result: GenerateResult & { mid: string }; error?: undefined } | { id: number; error: string; result?: undefined };
const post = (msg: WorkerResponse) => self.postMessage(msg);

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { id, mid, args } = e.data;
  try {
    const m = CARS.find((x) => x.id === mid)!;
    const r = generate(m, args);
    post({ id, result: { ...r, mid } });
  } catch (err) {
    const msg = (err as { message?: unknown } | null)?.message;
    post({ id, error: String(err && msg ? msg : err) });
  }
};
