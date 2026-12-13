import Quiz from "../../client/src/components/Quiz"

describe('Quiz Component', () => {
  beforeEach(() => {
    cy.intercept({
        method: 'GET',
        url: '/api/questions/random'
      },
      {
        fixture: 'questions.json',
        statusCode: 200
      }
      ).as('getRandomQuestion')
    });

  it('should start the quiz and display the first question', () => {
    cy.mount(<Quiz />);
    cy.get('button').contains('Start Quiz').click();
    cy.get('.card').should('be.visible');
    cy.get('h2').should('not.be.empty');
  });

  it('names each answer button with its number and answer text', () => {
    cy.mount(<Quiz />);
    cy.contains('button', 'Start Quiz').click();

    cy.fixture('questions.json').then(([question]) => {
      question.answers.forEach((answer, index) => {
        cy.get('.card button').eq(index)
          .should('have.attr', 'aria-label', `${index + 1}. ${answer.text}`);
      });
    });
  });

  it('moves focus to the next question heading', () => {
    cy.fixture('questions.json').then(([first]) => {
      answerWith({ body: [first, { ...first, question: 'Second question?' }] });
    });
    cy.mount(<Quiz />);
    cy.contains('button', 'Start Quiz').click();
    cy.contains('button', '1').click();

    cy.contains('h2', 'Second question?').should('have.focus')
      .and('have.css', 'outline-style', 'none');

    cy.contains('button', '1').click();
    cy.contains('h2', 'Quiz Completed').should('have.focus');
  });

  it('clears the alert while retrying and alerts again on failure', () => {
    const failure = { statusCode: 500, body: {} };
    answerWith(failure);
    cy.mount(<Quiz />);
    cy.contains('button', 'Start Quiz').click();
    cy.get('[role="alert"]').should('be.visible');

    let release;
    const pending = new Cypress.Promise(resolve => { release = resolve; });
    answerWith(req => pending.then(() => req.reply(failure)));
    cy.contains('button', 'Try Again').click();
    cy.contains('button', 'Loading...').should('be.disabled');
    cy.get('[role="alert"]').should('not.exist').then(() => release());
    cy.get('[role="alert"]').should('be.visible').and('contain', 'could not be loaded');
    cy.contains('button', 'Try Again').should('be.enabled');
  });

  it('should answer questions and complete the quiz', () => {
    cy.mount(<Quiz />);
    cy.get('button').contains('Start Quiz').click();

    // Answer questions
    cy.get('button').contains('1').click();

    // Verify the quiz completion
    cy.get('.alert-success').should('be.visible').and('contain', 'Your score');
  });

  it('should restart the quiz after completion', () => {
    cy.mount(<Quiz />);
    cy.get('button').contains('Start Quiz').click();

    // Answer questions
    cy.get('button').contains('1').click();

    // Restart the quiz
    cy.get('button').contains('Take New Quiz').click();

    // Verify the quiz is restarted
    cy.get('.card').should('be.visible');
    cy.get('h2').should('not.be.empty');
  });

  const answerWith = (reply) => cy.intercept('GET', '/api/questions/random', reply);

  [
    ['the server fails', { statusCode: 500, body: { error: 'Could not load the questions.' } }],
    ['there are no questions', { statusCode: 200, body: [] }],
  ].forEach(([name, reply]) => {
    it(`should offer another try when ${name}`, () => {
      answerWith(reply);
      cy.mount(<Quiz />);
      cy.contains('button', 'Start Quiz').click();
      cy.contains('could not be loaded').should('be.visible');
      cy.get('[role="status"]').should('not.exist');

      answerWith({ fixture: 'questions.json' });
      cy.contains('button', 'Try Again').click();
      cy.contains('h2', 'Which is the correct answer?');
      cy.contains('could not be loaded').should('not.exist');
    });
  });

  it('should not bring back the old questions when a restart fails', () => {
    cy.mount(<Quiz />);
    cy.contains('button', 'Start Quiz').click();
    cy.contains('button', '1').click();

    answerWith({ statusCode: 500, body: {} });
    cy.contains('button', 'Take New Quiz').click();
    cy.contains('could not be loaded').should('be.visible');
    cy.contains('Which is the correct answer?').should('not.exist');
    cy.contains('button', 'Try Again');
  });

  it('should stop waiting for a server that never answers', () => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    cy.stub(AbortSignal, 'timeout').callsFake(() => timeout(300));
    answerWith({ fixture: 'questions.json', delay: 60000 });
    cy.mount(<Quiz />);
    cy.contains('button', 'Start Quiz').click();
    cy.contains('button', 'Loading').should('be.disabled');
    cy.contains('could not be loaded').should('be.visible');
  });
});
