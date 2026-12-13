import Question from '../models/Question.js';

// Every deploy runs this against the live database. The new questions go in before the old ones
// come out, so visitors always have a quiz and a failed deploy loses nothing.
// A broken question file must not empty the quiz, and a question without answers would stop a player there.
export async function replaceQuestions(questions: { answers?: unknown[] }[]) {
  if (!Array.isArray(questions) || !questions.length || questions.some(({ answers }) => !Array.isArray(answers) || !answers.length)) {
    throw new Error('The question file is empty or has a question without answers. The old questions stay.');
  }
  const old = await Question.distinct('_id');
  await Question.insertMany(questions);
  await Question.deleteMany({ _id: { $in: old } });
}
