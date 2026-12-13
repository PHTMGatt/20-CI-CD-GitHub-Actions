import { useEffect, useRef, useState } from 'react';
import type { Question } from '../models/Question.js';
import { getQuestions } from '../services/questionApi.js';

const Quiz = () => {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [quizCompleted, setQuizCompleted] = useState(false);
  const [quizStarted, setQuizStarted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const headingRef = useRef<HTMLHeadingElement>(null);

  // Every new screen starts at its heading, so keyboard and screen-reader players hear what changed.
  useEffect(() => {
    headingRef.current?.focus();
  }, [quizStarted, currentQuestionIndex, quizCompleted]);

  const handleAnswerClick = (isCorrect: boolean) => {
    if (isCorrect) {
      setScore(score + 1);
    }

    const nextQuestionIndex = currentQuestionIndex + 1;
    if (nextQuestionIndex < questions.length) {
      setCurrentQuestionIndex(nextQuestionIndex);
    } else {
      setQuizCompleted(true);
    }
  };

  const handleStartQuiz = async () => {
    setLoading(true);
    try {
      const questions = await getQuestions();

      if (!questions?.length) {
        throw new Error('The server sent no questions.');
      }

      setQuestions(questions);
      setLoadFailed(false);
      setQuizStarted(true);
      setQuizCompleted(false);
      setScore(0);
      setCurrentQuestionIndex(0);
    } catch (err) {
      console.error(err);
      // Back to the start screen, so a failed restart never replays the old questions.
      setLoadFailed(true);
      setQuizStarted(false);
    }
    setLoading(false);
  };

  if (!quizStarted) {
    return (
      <div className="p-4 text-center">
        {loadFailed && (
          <div className="alert alert-danger" role="alert">
            The questions could not be loaded.
          </div>
        )}
        <button className="btn btn-primary d-inline-block mx-auto" onClick={handleStartQuiz} disabled={loading}>
          {loading ? 'Loading...' : loadFailed ? 'Try Again' : 'Start Quiz'}
        </button>
      </div>
    );
  }

  if (quizCompleted) {
    return (
      <div className="card p-4 text-center">
        <h2 ref={headingRef} tabIndex={-1} style={{ outlineStyle: 'none' }}>Quiz Completed</h2>
        <div className="alert alert-success">
          Your score: {score}/{questions.length}
        </div>
        <button className="btn btn-primary d-inline-block mx-auto" onClick={handleStartQuiz} disabled={loading}>
          {loading ? 'Loading...' : 'Take New Quiz'}
        </button>
      </div>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];

  return (
    <div className='card p-4'>
      <h2 ref={headingRef} tabIndex={-1} style={{ outlineStyle: 'none' }}>{currentQuestion.question}</h2>
      <div className="mt-3">
      {currentQuestion.answers.map((answer, index) => (
        <div key={index} className="d-flex align-items-center mb-2">
          <button className="btn btn-primary" aria-label={`${index + 1}. ${answer.text}`} onClick={() => handleAnswerClick(answer.isCorrect)}>{index + 1}</button>
          <div className="alert alert-secondary mb-0 ms-2 flex-grow-1">{answer.text}</div>
        </div>
      ))}
      </div>
    </div>
  );
};

export default Quiz;
