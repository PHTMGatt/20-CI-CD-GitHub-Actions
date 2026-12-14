import type { Question } from '../models/Question.js';

const patience = 75_000;

export const getQuestions = async (): Promise<Question[]> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // Give up on a server that never answers, so the player can try again. A sleeping free server can need about a
    // minute to wake, so wait longer than that. Older browsers have no AbortSignal.timeout.
    let signal = globalThis.AbortSignal?.timeout?.(patience);
    if (!signal && typeof AbortController !== 'undefined') {
      const controller = new AbortController();
      signal = controller.signal;
      timer = setTimeout(() => controller.abort(), patience);
    }
    const response = await fetch('/api/questions/random', { signal });
    if (!response.ok) {
      throw new Error('Network response was not ok');
    }
    const data: Question[] = await response.json();
    return data;
  } catch (error) {
    console.error('Failed to fetch questions:', error);
    throw error;
  } finally {
    clearTimeout(timer);
  }
};
