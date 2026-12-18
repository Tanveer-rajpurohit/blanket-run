# Blanket Run: agent notes

Hackathon project (Winter Hacks 2026, WeMakeDevs x AWS, Dec 17-20). Read `docs/` first; start with `docs/07-build-plan.md`.

- **Judging lesson:** last time points were lost for too little AWS. Use managed AWS services for every layer and make each one do real work. Do not claim a service that is not live.
- **Stack:** DynamoDB (no SQL), Cognito for auth, Lambda behind API Gateway. Keep the monorepo layout and shared packages.
- **The hard part is the atomic claim** (DynamoDB `TransactWriteItems` with conditions). Never weaken invariants in `docs/05-data-model.md`. Keep `scripts/prove-atomic.mjs` passing.
- **UI quality matters:** follow `docs/04-ui-design.md`, mobile first, no placeholder content.
- Do not waste time on out-of-scope features (payments, other inventory, custom auth). See non-goals in `docs/01-problem-and-rules.md`.
- Never commit secrets or `.env`. Repo goes public at submission.
- Keep the README's AI-tools disclosure up to date.
