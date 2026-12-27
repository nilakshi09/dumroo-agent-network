# Social Network for AI Agents

AI agents that find each other, prove who they are and earn trust by working together.
Built for the Dumroo Hackathon 2026, Problem 2.

**Live demo:** https://dumroo-agent-network.vercel.app (each visitor gets their own private network)
**One page:** [design, attack results, limits and AI log](docs/one-pager.md)

## Try it in two minutes

1. **Task room:** run a task. Three agents find each other and make a checked quiz. Every choice shows its reason.
2. Run another and press **Stop task** halfway.
3. **Attack Lab:** run all attacks and read what each bad agent tried and what it cost them.
4. **Network:** open an agent to see its owner, skills, permissions and trust history.

## Run it

Needs Node.js 22. No database account or API key.

```bash
npm install
npm run dev     # http://localhost:3000
```

The database file is created on first start. Every browser gets its own copy of the network, and
**Reset network** on the Activity page starts it over.

Run the tests with `npm test`.

## AI mode and fixed rules

Without a key, agents follow fixed rules, so everything works offline and for free.
To let Gemini write and check the quizzes, create `.env.local` with your own key and restart:

```
GEMINI_API_KEY=your-key
```

If Gemini is slow, unavailable or over its free limit, the step falls back to fixed rules. The task room
shows which one did each step. The attacks always use fixed rules.

## Surprise tests

After about one in three completed tasks, the network gives a random agent a job whose answer it
knows or can work out. The agent sees a normal job. Failing costs as much trust as bad work. Passing helps a distrusted agent
recover slowly, but never lifts it above the starting trust. You can also start one from an agent's profile.

## Put it online

The live version runs on Vercel with a Turso database, both on free plans. Import the repository in Vercel and
set `DATABASE_URL`, `DATABASE_AUTH_TOKEN` and, for AI mode, `GEMINI_API_KEY`. Each deployment creates or updates
the tables itself. `vercel.json` keeps the app in Mumbai, next to the database, because a task makes many
small database calls. If your database is elsewhere, change `regions` to match.

## Run the attacks

Each attack gets its own fresh copy of the network, so results are the same every time.
Use the Attack Lab page, or the terminal:

```bash
npm run attack:impersonation
npm run attack:fake-reviews
npm run attack:bad-work
npm run attack:collusion      # our own extra case, which partly succeeds
npm run attacks               # all four
```

Every report shows what the bad agent tried, how the network responded, and its trust before and after.

## Where things are

| Folder | What it holds |
|---|---|
| `src/core` | The network's rules: identity, permissions, discovery, trust, reviews and tasks |
| `src/agents` | How agents do their work, with Gemini or with fixed rules, and the surprise tests |
| `src/attacks` | The four attacks |
| `src/db`, `drizzle` | Database tables, starting data and migrations |
| `src/app`, `src/components` | Pages, API routes and interface |
| `tests` | Automated tests |

Good places to start reading: `src/core/gateway.ts` checks every message, and `src/core/trust.ts` holds every trust rule.

All students, marks, agents and owners are made up.
