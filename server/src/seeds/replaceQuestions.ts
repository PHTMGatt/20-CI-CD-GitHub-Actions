import mongoose from 'mongoose';
import Question from '../models/Question.js';

type SeedQuestion = { question?: string; answers?: { text?: string; isCorrect?: boolean }[] };

const incoming = 'questions_incoming_';
const backup = 'questions_backup_';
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

  await swapIn(rows.map((row) => row.toObject()));
}

// Puts a saved set back exactly as it was. The set it replaces is saved too, so a restore can be undone.
export async function restoreQuestions(name: string) {
  const db = mongoose.connection.db!;
  const saved = (await db.listCollections({}, { nameOnly: true }).toArray())
    .map((found) => found.name).filter((found) => found.startsWith(backup)).sort();
  const rows = saved.includes(name) ? await db.collection(name).find<SeedQuestion>({}).toArray() : [];
  if (!rows.length) {
    throw new Error(`"${name}" is not a saved question set, or it is empty. Nothing changed. Saved sets, oldest first: ${saved.join(', ') || 'none'}`);
  }
  await swapIn(rows);
}

// What a player sees, whatever the order or the ids.
const content = (rows: SeedQuestion[]) => JSON.stringify(rows.map(({ question, answers }) =>
  JSON.stringify([question, answers?.map(({ text, isCorrect }) => [text, isCorrect])])).sort());

// Fills a collection of its own and renames it, so the name never holds half a set.
async function fill(name: string, rows: object[]) {
  const copy = mongoose.connection.db!.collection(incoming + new mongoose.Types.ObjectId());
  await copy.insertMany(rows);
  await copy.rename(name, { dropTarget: true });
}

async function swapIn(rows: SeedQuestion[]) {
  const db = mongoose.connection.db!;
  const live = await Question.collection.find<SeedQuestion>({}).toArray();
  // A second deploy of the same questions has nothing to replace, so it must not add another backup.
  if (content(live) === content(rows)) {
    console.log('These questions are already live.');
    return;
  }
  // Save first: if this fails, the live questions stay. Backups are small and are never cleared automatically.
  if (live.length) {
    const name = backup + new mongoose.Types.ObjectId();
    await fill(name, live);
    console.log(`Saved the ${live.length} questions being replaced as ${name}`);
  }
  await fill(Question.collection.collectionName, rows);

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
