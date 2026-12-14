import type { Request, Response } from 'express';
import { randomQuiz } from '../services/questionBank.js';

// gets a set of random questions
export const getRandomQuestions = async (_req: Request, res: Response) => {
  try {
    res.status(200).json(await randomQuiz());
  } catch (err) {
    console.error('Could not load questions:', err);
    res.status(500).json({ error: 'Could not load the questions.' });
  }
};
