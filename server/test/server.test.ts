import { readdirSync, readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// The whole suite runs without a database: every question read is replaced below.
const bank = Array.from({ length: 20 }, (_, i) => ({
  _id: String(i),
  question: `Question ${i}`,
  answers: [{ _id: `a${i}`, text: 'Yes', isCorrect: true }],
}));

let Question: typeof import('../src/models/Question.js').default;
let base: string;
let close: () => Promise<unknown>;

beforeEach(async () => {
  vi.resetModules(); // Each test starts with an empty cache.
  vi.spyOn(console, 'error').mockImplementation(() => {});
  ({ default: Question } = await import('../src/models/Question.js'));
  const { default: app } = await import('../src/app.js');
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
});

afterEach(async () => {
  await close();
  mongoose.deleteModel('Question');
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const random = () => fetch(`${base}/api/questions/random`);
const mockBank = (load: () => Promise<unknown[]>) => vi.spyOn(Question, 'aggregate').mockImplementation(load as never);

test('the page and the API both carry the protective headers', async () => {
  mockBank(async () => bank);
  for (const path of ['/', '/api/questions/random']) {
    const { headers } = await fetch(base + path);
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('x-frame-options')).toBe('DENY');
    expect(headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(headers.get('x-powered-by')).toBeNull();
    expect(headers.get('strict-transport-security')).toBeNull();
  }
  vi.stubEnv('NODE_ENV', 'production');
  expect((await random()).headers.get('strict-transport-security')).toMatch(/max-age=[1-9]/);
});

test('a database failure answers 500 without any detail, and the next request tries again', async () => {
  const load = mockBank(async () => { throw new Error('private storage diagnostic'); });
  const failed = await random();
  expect(failed.status).toBe(500);
  expect(await failed.json()).toEqual({ error: 'Could not load the questions.' });
  load.mockImplementation((async () => bank) as never);
  expect((await random()).status).toBe(200);
});

test.each([
  ['malformed JSON', 400, {}, '{"a":'],
  ['an oversized body', 413, {}, `"${'a'.repeat(200_000)}"`],
  ['an unknown encoding', 415, { 'Content-Encoding': 'made-up' }, '{}'],
])('%s keeps its status %i and hides the details in every environment', async (_name, status, headers, body) => {
  for (const environment of ['', 'development', 'production']) {
    vi.stubEnv('NODE_ENV', environment);
    const response = await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body });
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: 'That request could not be handled.' });
  }
});

test('requests in one minute share a single read of the question bank', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const load = mockBank(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100)); // Let the other requests arrive.
    return bank;
  });
  for (const response of await Promise.all([random(), random(), random()])) expect(response.status).toBe(200);
  await random();
  expect(load).toHaveBeenCalledTimes(1);
  vi.setSystemTime(Date.now() + 60_001);
  await random();
  expect(load).toHaveBeenCalledTimes(2);
});

test('each response is its own random ten, with no repeats and every question reachable', async () => {
  mockBank(async () => bank);
  const seen = new Set<string>();
  const orders = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const questions: typeof bank = await (await random()).json();
    const ids = questions.map((question) => question._id);
    expect(new Set(ids).size).toBe(10);
    expect(questions[0]).toEqual(bank[Number(ids[0])]);
    ids.forEach((id) => seen.add(id));
    orders.add(ids.join());
  }
  expect(seen.size).toBe(20);
  expect(orders.size).toBeGreaterThan(1);
});

test('an empty question bank is not remembered', async () => {
  const load = mockBank(async () => []);
  expect(await (await random()).json()).toEqual([]);
  load.mockImplementation((async () => bank) as never);
  expect(await (await random()).json()).toHaveLength(10);
});

test('every package the server imports is a runtime dependency', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const sources = readdirSync(new URL('../src', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts'));
  const imported = sources.flatMap((name) => [...read(`../src/${name.replaceAll('\\', '/')}`).matchAll(/^import (?:.* from )?['"]([^.'"][^'"]*)['"]/gm)])
    .map((match) => match[1])
    .filter((name) => !name.startsWith('node:') && !builtinModules.includes(name));
  const { dependencies } = JSON.parse(read('../package.json'));
  const lock = JSON.parse(read('../package-lock.json'));
  expect(imported).toContain('dotenv');
  for (const name of new Set(imported)) {
    expect(dependencies).toHaveProperty([name]);
    expect(lock.packages[''].dependencies).toHaveProperty([name]);
    expect(lock.packages[`node_modules/${name}`].dev).toBeUndefined();
  }
});
