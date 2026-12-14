import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import questions from '../src/seeds/pythonQuestions.json';
import Question from '../src/models/Question.js';
import { replaceQuestions } from '../src/seeds/replaceQuestions.js';

const question = (name: string) => ({ question: name, answers: [{ text: 'This', isCorrect: true }, { text: 'That', isCorrect: false }] });
const version = (name: string, size = 20) => Array.from({ length: size }, (_, i) => question(`${name} ${i}`));

test('every shipped question has exactly one correct answer', () => {
  const invalid = questions.filter(({ answers }) => answers.filter(answer => answer.isCorrect).length !== 1);
  expect(invalid.map(({ question }) => question)).toEqual([]);
});

test('range scores the Python 3 sequence description as correct', () => {
  const range = questions.find(({ question }) => question === 'What does the range function do?');
  expect(range?.answers.filter(answer => answer.isCorrect).map(answer => answer.text))
    .toEqual(['Creates an immutable sequence of integers']);
});

// These need a real database, because the swap is the database's own. They empty it, so only one on this computer will do.
// CI starts one. Elsewhere, set TEST_MONGODB_URI to run them.
const uri = process.env.TEST_MONGODB_URI;
if (process.env.CI && !uri) throw new Error('CI must run the seed tests against a database.');
if (uri && !/^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/[^/]*test[^/]*$/.test(uri)) throw new Error('TEST_MONGODB_URI must be a test database on this computer.');

describe.skipIf(!uri)('replacing the live questions', () => {
  const stored = async () => (await Question.find().lean()).map((row) => row.question).sort();
  const names = (questions: { question: string }[]) => questions.map((row) => row.question).sort();
  const leftovers = async () => (await mongoose.connection.db!.listCollections({ name: /incoming/ }).toArray()).map(({ name }) => name);

  beforeAll(async () => { await mongoose.connect(uri!); });
  beforeEach(async () => {
    vi.restoreAllMocks();
    await mongoose.connection.dropDatabase();
    await Question.insertMany(version('old'));
  });
  afterAll(async () => { await mongoose.disconnect(); });

  test('the new questions replace the old ones', async () => {
    await replaceQuestions(version('new', 12));
    expect(await stored()).toEqual(names(version('new', 12)));
    expect(await leftovers()).toEqual([]);
  });

  test('the first seed fills an empty database', async () => {
    await mongoose.connection.dropDatabase();
    await replaceQuestions(version('new'));
    expect(await stored()).toEqual(names(version('new')));
  });

  test('seeds at the same time leave one full set, and visitors only ever see a full set', async () => {
    const versions = ['old', 'a', 'b', 'c', 'd'].map((name) => names(version(name)));
    for (let round = 0; round < 10; round++) {
      let seeding = true;
      const visitor = (async () => {
        let visits = 0;
        do { expect(versions).toContainEqual(await stored()); visits++; } while (seeding);
        return visits;
      })();
      await Promise.all(['a', 'b', 'c', 'd'].map((name) => replaceQuestions(version(name)))).finally(() => { seeding = false; });
      expect(await visitor).toBeGreaterThan(0);
      expect(versions.slice(1)).toContainEqual(await stored());
    }
    expect(await leftovers()).toEqual([]);
  });

  test('a seed cut off before the swap changes nothing, and its copy is cleared away later', async () => {
    const { db } = mongoose.connection;
    const old = `questions_incoming_${mongoose.Types.ObjectId.createFromTime(Date.now() / 1000 - 7200)}`;
    const running = `questions_incoming_${new mongoose.Types.ObjectId()}`;
    for (const name of [old, running]) await db!.collection(name).insertOne({ question: 'half' });
    expect(await stored()).toEqual(names(version('old')));
    await replaceQuestions(version('new'));
    expect(await stored()).toEqual(names(version('new')));
    expect(await leftovers(), 'another seed may still be using its copy').toEqual([running]);
  });

  test('a clean-up that fails after the swap does not fail the seed', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(mongoose.connection.db!, 'listCollections').mockImplementationOnce(() => { throw new Error('listing refused'); });
    await expect(replaceQuestions(version('new'))).resolves.toBeUndefined();
    expect(await stored()).toEqual(names(version('new')));
    expect(warned).toHaveBeenCalled();
  });

  test('a broken question file changes nothing', async () => {
    const good = question('good');
    const unanswerable = { question: 'bad', answers: [{ text: 'This', isCorrect: false }, { text: 'That', isCorrect: false }] };
    for (const broken of [[], {}, [good, { question: 'bad' }], [good, { question: 'bad', answers: [] }], [good, unanswerable]]) {
      await expect(replaceQuestions(broken as never)).rejects.toThrow('The old questions stay');
    }
    await expect(replaceQuestions([good, { answers: good.answers }] as never)).rejects.toThrow('question');
    expect(await stored()).toEqual(names(version('old')));
    expect(await leftovers()).toEqual([]);
  });
});
