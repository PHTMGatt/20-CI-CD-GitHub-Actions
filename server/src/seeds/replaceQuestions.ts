import Question from '../models/Question.js';

// Every deploy runs this against the live database. The new questions go in before the old ones
// come out, so visitors always have a quiz and a failed deploy loses nothing.
export async function replaceQuestions(questions: object[]) {
  const old = await Question.distinct('_id');
  await Question.insertMany(questions);
  await Question.deleteMany({ _id: { $in: old } });
}
