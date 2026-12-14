import mongoose from 'mongoose';
import Question from '../models/Question.js';

type SeedQuestion = { question?: string; answers?: { text?: string; isCorrect?: boolean }[] };

const incoming = 'questions_incoming_';
const anHour = 60 * 60 * 1000;

// Every deploy runs this against the live database, and two deploys can run it at the same time.
// Each run fills a collection of its own, then the database swaps that in for the live one in a single step.
// So visitors always get one full set: a run that is cut off changes nothing, and of two runs the last swap wins.
export async function replaceQuestions(questions: SeedQuestion[]) {
  // A broken question file must not empty the quiz, and a player can't score on a question without one correct answer.
  if (!Array.isArray(questions) || !questions.length
    || questions.some(({ answers }) => !Array.isArray(answers) || answers.filter(({ isCorrect }) => isCorrect === true).length !== 1)) {
    throw new Error('The question file is empty or has a question without exactly one correct answer. The old questions stay.');
  }
  const rows = questions.map((question) => new Question(question));
  await Promise.all(rows.map((row) => row.validate()));

  const db = mongoose.connection.db!;
  const copy = db.collection(incoming + new mongoose.Types.ObjectId());
  await copy.insertMany(rows.map((row) => row.toObject()));
  await copy.rename(Question.collection.collectionName, { dropTarget: true });

  // The new questions are live from here on, so a failed clean-up is logged and not reported as a failed seed.
  // A run that was cut off leaves its copy behind. Only clear old ones: a newer one may belong to a run still going.
  try {
    for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) {
      const id = name.startsWith(incoming) ? name.slice(incoming.length) : '';
      if (mongoose.isObjectIdOrHexString(id) && new mongoose.Types.ObjectId(id).getTimestamp().getTime() < Date.now() - anHour) {
        await db.dropCollection(name);
      }
    }
  } catch (err) {
    console.warn('The new questions are in place, but old copies could not be cleared:', (err as Error).message);
  }
}
