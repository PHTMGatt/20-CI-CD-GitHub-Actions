import { afterEach, expect, test, vi } from 'vitest';
import Question from '../src/models/Question.js';
import { replaceQuestions } from '../src/seeds/replaceQuestions.js';

afterEach(() => { vi.restoreAllMocks(); });

// A stand-in for the collection. No database is used.
function bank(ids: string[]) {
  const stored = new Set(ids);
  const sizes: number[] = [];
  vi.spyOn(Question, 'distinct').mockImplementation((async () => [...stored]) as never);
  const insert = vi.spyOn(Question, 'insertMany').mockImplementation((async (added: { _id: string }[]) => {
    added.forEach(({ _id }) => stored.add(_id));
    sizes.push(stored.size);
  }) as never);
  vi.spyOn(Question, 'deleteMany').mockImplementation((async ({ _id }: { _id: { $in: string[] } }) => {
    _id.$in.forEach((id) => stored.delete(id));
    sizes.push(stored.size);
  }) as never);
  return { stored, sizes, insert };
}

test('a deploy swaps the questions without ever leaving the quiz empty', async () => {
  const { stored, sizes } = bank(['old1', 'old2']);
  await replaceQuestions([{ _id: 'new1' }, { _id: 'new2' }]);
  expect([...stored]).toEqual(['new1', 'new2']);
  expect(Math.min(...sizes)).toBeGreaterThan(0);
});

test('a failed deploy keeps the questions that were there', async () => {
  const { stored, insert } = bank(['old1', 'old2']);
  insert.mockRejectedValue(new Error('storage unavailable') as never);
  await expect(replaceQuestions([{ _id: 'new1' }])).rejects.toThrow('storage unavailable');
  expect([...stored]).toEqual(['old1', 'old2']);
});
