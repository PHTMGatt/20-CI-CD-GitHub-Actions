# CI/CD Pipeline with GitHub Actions and Render

A MERN tech quiz used to practise a real delivery pipeline: Cypress component tests run on every pull request, and a merge to `main` builds the app and deploys it to Render.

![Tech quiz question screen](docs/screenshot.png)

**Live app:** https://two0-ci-cd-github-actions-zubp.onrender.com

> Hosted on Render's free tier, so the first visit after a quiet spell can take a while to wake up.

![Cypress results from an earlier version of the CI workflow](./Assets/19-Actions-Cypress-Tests.png)

*Cypress results from an earlier version of the workflow, which ran a Node 18, 20 and 22 matrix. The current workflow runs on Node 22 only.*

## What it does

- **CI** (`.github/workflows/tests.yml`): on pull requests to `develop` or `main`, installs with `npm ci`, builds the app and runs the Cypress component tests.
- **CD** (`.github/workflows/deploy.yml`): runs only when a pull request into `main` is closed and merged. It installs, verifies the production build, then calls the Render deploy hook once.
- **The app:** a React and TypeScript quiz served by an Express API, with questions stored in MongoDB.
- **Branching:** `feature/*` to `develop` to `main`.

## Tech stack

| Area | Tools |
|---|---|
| Front end | React 19, TypeScript, Vite 8 |
| Back end | Node.js 22, Express 5, Mongoose 9, MongoDB |
| Testing | Cypress 16 (component tests), Vitest (server and page loading) |
| CI/CD | GitHub Actions, Render |

## Run it locally

Needs Node.js 22 and a MongoDB database. Copy `server/.env.EXAMPLE` to `server/.env` and set:

- `MONGODB_URI`
- `PORT` (optional, defaults to 3001)

```bash
npm install     # installs root, server and client dependencies
npm run build   # builds the server and the client
npm run seed    # loads the questions into MongoDB
npm start       # serves the app on http://localhost:3001
```

For development with live reload, use `npm run develop`.

## Test it

```bash
npm run test-component   # Cypress component tests, headless (what CI runs)
npm run test-gui         # open the Cypress UI
npm test --prefix server -- --run   # server tests (CI runs them in security-low)
npm test --prefix client -- --run   # how the page loads its questions (CI too)
```

The tests that replace the stored questions are skipped unless `TEST_MONGODB_URI` names a local test database, such as `mongodb://127.0.0.1:27017/quiztest`. They empty it. CI starts its own.

## Pipeline setup

The deploy workflow needs one repository secret, `RENDER_DEPLOY_HOOK`, holding the Render deploy hook URL. It is never stored in the repo.

Render settings, read on 2026-12-13:

| Setting | Value |
|---|---|
| Live commit | `47ea234` (record the new one here before each release) |
| Build Command | `npm run render-build && npm run seed` |
| Start Command | `npm run start` |
| Variables | `MONGODB_URI`. Render sets `PORT`, and `NODE_ENV=production` [at run time only](https://render.com/docs/environment-variables). Don't add `NODE_ENV`: the build would see it and skip its own tools. |

So every deploy replaces the stored questions with the ones in `server/src/seeds/pythonQuestions.json`. The swap is one step: a deploy that stops halfway changes nothing, and two at once still leave one full set.

### After a deploy

Open the site, start a quiz and see a real question. The deploy workflow only asks Render to start, so a green run does not show that the site works.

### Way back

1. Render dashboard, Events, roll back to the deploy of the live commit in the table above. The commands and variables stay as they are.
2. Open the site, start a quiz and see a real question.

Rolling back the app doesn't roll back the questions, because a rollback doesn't run the build or the seed again. Both versions read the same question format, so the older app works with the newer questions.

Render [turns off automatic deploys](https://render.com/docs/rollbacks) after a rollback. The deploy hook in `deploy.yml` still works, so don't merge to `main` until it is fixed.

### Known issues

- **Every merge deploys twice:** once from the `deploy.yml` hook and once from Render's own "After CI Checks Pass" setting. Recommended, not done yet: set Auto-Deploy to Off on Render and keep the hook, so the pipeline in this repo is the only trigger. To undo it, turn the setting back on.
- **The browser receives the correct answers** with the questions, so a player can look them up. Fixing that means scoring on the server.

## What I learned / built

- Splitting CI and CD into separate workflows, and making deploys fire only on a merged pull request rather than any closed one.
- Keeping a deploy hook in a GitHub secret and failing the job loudly (`curl --fail`) if the hook call breaks.
- Running component tests with Cypress against a mocked API so the pipeline needs no database.
