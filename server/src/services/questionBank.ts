import Question from '../models/Question.js';

const lifetime = 60_000;
const quizLength = 10;

let bank: { questions: unknown[]; expires: number } | undefined;
let loading: Promise<unknown[]> | undefined;

// Read the questions at most once a minute, however many visitors ask. Requests that arrive
// during a read wait for that same read. Failures and empty banks are not remembered.
async function loadBank() {
  if (bank && bank.expires > Date.now()) return bank.questions;
  loading ??= Question.aggregate([{ $project: { __v: 0 } }])
    .then((questions) => {
      bank = questions.length ? { questions, expires: Date.now() + lifetime } : undefined;
      return questions;
    })
    .finally(() => { loading = undefined; });
  return loading;
}

// Shuffle only as far as the quiz is long, on a copy, so each visitor gets their own ten.
export async function randomQuiz() {
  const questions = [...await loadBank()];
  const length = Math.min(quizLength, questions.length);
  for (let i = 0; i < length; i++) {
    const pick = i + Math.floor(Math.random() * (questions.length - i));
    [questions[i], questions[pick]] = [questions[pick], questions[i]];
  }
  return questions.slice(0, length);
}
