import db from "../config/connection.js";
import { replaceQuestions } from "./replaceQuestions.js";

import pythonQuestions from './pythonQuestions.json' with { type: "json" };

db.once('open', async () => {
  await replaceQuestions(pythonQuestions);

  console.log('Questions seeded!');
  process.exit(0);
});
