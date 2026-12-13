import { afterEach, expect, test, vi } from 'vitest';
import questions from '../src/seeds/pythonQuestions.json';
import Question from '../src/models/Question.js';
import { replaceQuestions } from '../src/seeds/replaceQuestions.js';

afterEach(() => { vi.restoreAllMocks(); });

const question = (_id: string) => ({ _id, question: 'Which one?', answers: [{ text: 'This', isCorrect: true }] });

test('every shipped question has exactly one correct answer', () => {
  const invalid = questions.filter(({ answers }) => answers.filter(answer => answer.isCorrect).length !== 1);
  expect(invalid.map(({ question }) => question)).toEqual([]);
});

test('range scores the Python 3 sequence description as correct', () => {
  const range = questions.find(({ question }) => question === 'What does the range function do?');
  expect(range?.answers.filter(answer => answer.isCorrect).map(answer => answer.text))
    .toEqual(['Creates an immutable sequence of integers']);
});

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
  await replaceQuestions([question('new1'), question('new2')]);
  expect([...stored]).toEqual(['new1', 'new2']);
  expect(Math.min(...sizes)).toBeGreaterThan(0);
});

test('a broken question file changes nothing', async () => {
  const { stored, insert } = bank(['old1', 'old2']);
  for (const broken of [[], [question('new1'), { _id: 'new2' }], [{ ...question('new1'), answers: [] }], {}]) {
    await expect(replaceQuestions(broken as never)).rejects.toThrow('The old questions stay');
  }
  expect(insert).not.toHaveBeenCalled();
  expect([...stored]).toEqual(['old1', 'old2']);
});

test('a failed deploy keeps the questions that were there', async () => {
  const { stored, insert } = bank(['old1', 'old2']);
  insert.mockRejectedValue(new Error('storage unavailable') as never);
  await expect(replaceQuestions([question('new1')])).rejects.toThrow('storage unavailable');
  expect([...stored]).toEqual(['old1', 'old2']);
});
