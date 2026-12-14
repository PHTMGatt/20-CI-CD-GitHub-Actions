import db from "../config/connection.js";
import { replaceQuestions, restoreQuestions } from "./replaceQuestions.js";

import pythonQuestions from './pythonQuestions.json' with { type: "json" };

db.once('open', async () => {
  // Set RESTORE_QUESTIONS to a saved set to put that back instead of the question file. See "Way back" in the README.
  const saved = process.env.RESTORE_QUESTIONS;
  if (saved) await restoreQuestions(saved);
  else await replaceQuestions(pythonQuestions);

  console.log(saved ? `Questions restored from ${saved}` : 'Questions seeded!');
  process.exit(0);
});
