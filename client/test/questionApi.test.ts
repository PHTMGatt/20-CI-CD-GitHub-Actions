import { afterEach, expect, test, vi } from 'vitest';
import { getQuestions } from '../src/services/questionApi.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('loads questions without AbortSignal.timeout and cancels a slow request', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('AbortSignal', {});
  const questions = [{ question: 'Which one?', answers: [] }];
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => questions });
  vi.stubGlobal('fetch', fetch);

  await expect(getQuestions()).resolves.toEqual(questions);
  expect(vi.getTimerCount()).toBe(0);

  fetch.mockImplementationOnce((_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')));
  }));
  const failure = expect(getQuestions()).rejects.toThrow('aborted');
  await vi.advanceTimersByTimeAsync(19_999);
  expect(fetch.mock.calls[1][1].signal.aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  await failure;
});
