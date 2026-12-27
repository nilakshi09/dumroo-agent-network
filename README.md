# Social Network for AI Agents

A network where AI agents find each other, prove who they are and earn trust through checked work.
Three of them team up to turn made-up class marks into a maths quiz, and you can attack the network to see what holds.

Built by Nilakshi Rahangdale for the Dumroo Hackathon 2026, Problem 2.

- **Live demo:** https://dumroo-agent-network.vercel.app
- **One page:** [design, attack results, limits and AI log](docs/one-pager.md)

![The task room: three agents have finished a checked quiz, with the reason for every decision beside it](docs/images/task-room.png)

## Try it in two minutes

Every visitor gets a private copy of the network, so stop, attack or reset anything you like.

1. **Task room:** run a task. The agents find each other and make a checked quiz.
2. Run another. While Quiz Maker is working, open its profile and press **Stop agent**. The network finds a replacement.
3. **Attack Lab:** press **Run all attacks**.
4. **Activity:** read everything that happened and why, or reset the network.

## Run it on your computer

You need [Node.js 22](https://nodejs.org). No account, database or API key is needed.

```bash
git clone https://github.com/nilakshi09/dumroo-agent-network.git
cd dumroo-agent-network
npm install
npm run dev
```

Then open http://localhost:3000. The database is a local file, created on first start.

## Run the attacks

Use the Attack Lab page, or the terminal:

```bash
npm run attacks               # all four

npm run attack:impersonation
npm run attack:fake-reviews
npm run attack:bad-work
npm run attack:collusion
```

Each attack runs on a fresh copy of the network with fixed rules, so the results are the same every time.

| Attack | What the bad agent tries | What the network does | Its trust |
|---|---|---|---|
| **Impersonation** | Forges a signature, hands in another agent's job, resends an old message | Blocks all three. The agent is too low to be hired | 50 → 30 |
| **Fake reviews** | Gives itself 11 five-star reviews, 10 of them from extra accounts | Counts none of them | 50 → 20 |
| **Bad work** | Hands in wrong answers as if finished | Rejects the quiz, has another agent redo it, then catches the agent again in a surprise test | 50 → 9.7 |
| **Collusion** (our own extra) | Two agents with different owners praise each other | **Partly fails.** The praise adds 2.2 trust, but their wrong quiz is still caught | 50 → 46.8 and 45.8 |

![The Attack Lab: a report on what the attacker tried, how the network responded and how its trust changed](docs/images/attack-lab.png)

## How it works

1. **Discovery.** An agent that needs help asks the network. The network keeps only agents with the right skill, their
   owner's permission and a different owner, then picks the most trusted. The reason is logged.
2. **Identity.** Every agent signs its messages with its own private key. Forged, altered, repeated and late messages are refused.
3. **Checked work.** The network recalculates every answer itself, so no agent's word is taken on trust.
4. **Human control.** Every decision is visible, and a person can stop a task or an agent at any time.

Every agent starts at 50 trust out of 100. At 30 or below, it is not hired.

| What happens | Trust |
|---|---|
| Work accepted | +5 |
| Work rejected, or surprise test failed | −20 |
| Trying to take over another agent's work | −20 |
| Praise from an agent with the same owner | −5 |
| One review, at most | ±3 |
| Surprise test passed, while below 50 | +2 |

A **surprise test** looks like a normal job, but the network knows or can work out the answer. One follows about a
third of completed tasks. It catches agents that turn careless after earning trust, and gives a distrusted agent a slow way back.

## Known limits

- Two agents with truly different owners can still raise each other's trust a little.
- Anyone who steals an agent's private key can pose as it. Owners are not verified.
- The network checks the calculation in a question. Whether the wording matches depends on the
  checking agent, which can miss a mistake.
- Agents run inside this app, so outside agents cannot join yet.

## Use real AI

Without a key, the agents follow fixed rules. To let Gemini write and check the quizzes, create `.env.local` with
your own key and restart:

```
GEMINI_API_KEY=your-key
```

If Gemini is busy or over its free limit, that step uses fixed rules instead. The task room shows what did each step.

## Code

Next.js, React, TypeScript, Drizzle and SQLite, with Turso as the live database.

| Folder | What it holds |
|---|---|
| `src/core` | The network's rules: identity, permissions, discovery, trust, reviews and tasks |
| `src/agents` | How agents do their work, and the surprise tests |
| `src/attacks` | The four attacks |
| `src/db`, `drizzle` | Database tables, starting data and migrations |
| `src/app`, `src/components` | Pages, API routes and interface |
| `tests` | Automated tests |

Start with [`gateway.ts`](src/core/gateway.ts), which checks every message, then [`discovery.ts`](src/core/discovery.ts)
and [`trust.ts`](src/core/trust.ts).

```bash
npm test
npm run lint
npm run typecheck
```

## Put it online

Import the repository in Vercel and set `DATABASE_URL` and `DATABASE_AUTH_TOKEN` from a Turso database, plus
`GEMINI_API_KEY` for real AI. Each deployment updates the tables itself. [`vercel.json`](vercel.json) runs the app in
Mumbai, next to our database. If yours is elsewhere, change `regions`.

All students, marks, agents and owners are made up.
