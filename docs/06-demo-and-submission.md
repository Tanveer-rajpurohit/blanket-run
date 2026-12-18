# 06 · Demo video and submission

`[secondhand]` Requirements: public repo, live URL, demo video under 3 minutes, writeup, AI tools disclosure. Confirm on the official page.

## 3-minute video script

| Time | Beat | Show |
|---|---|---|
| 0:00-0:20 | **The moment.** Cold night, WhatsApp chaos, two volunteers, one shelter left with nothing. | Short motion graphic, then the landing hero. |
| 0:20-1:05 | **The app works.** Collection point snaps a photo of donations, Bedrock counts them, stock goes live. Shelter pastes a WhatsApp message, need appears. Volunteer sees the ranked board and map. | Real flow on a phone and laptop side by side. |
| 1:05-1:55 | **The hard part.** Two devices claim the same last bundle. Exactly one wins, the loser gets the next best match. Run `prove-atomic`: 20 concurrent claims, 0 oversells. Shelter lowers its need, the volunteer is warned live. | Split screen, terminal result, board updating. |
| 1:55-2:35 | **It is AWS all the way down.** Console tour in 40 s: Amplify, Cognito, API Gateway, Lambda, DynamoDB item + stream, Step Functions execution for a lease, Bedrock invocation, CloudWatch dashboard with `ClaimConflict`. | Console tabs prepared in advance, one click each. |
| 2:35-2:55 | **Impact + close.** Impact page, live URL on screen. | Impact screen, link. |

Rules: no dead air, no typing on camera (pre-fill), pre-open every console tab, record in 1080p, captions on. Do a rehearsal before the real take.

## Pre-record checklist

- Demo data seeded with `pnpm seed`. Never an empty board.
- Cognito demo users exist and the role switcher works.
- Bedrock model access verified in-region the day before. Keep one known-good photo.
- Live URL loads on mobile data.
- CloudWatch dashboard has real datapoints (run `prove-atomic` an hour earlier).
- Screen recorder tested with audio.

## Writeup outline (README + submission form)

1. One-line pitch and the Riya story.
2. The problem and the hard part (race conditions).
3. What it does (screenshots or GIFs).
4. **How we solved the hard part:** the transaction, conditions, idempotency, lease expiry, proof script and its output.
5. **AWS usage table:** service, what it does, where in the repo. Same table as [03-aws-architecture.md](03-aws-architecture.md), only services that are actually live.
6. Architecture diagram (export from the doc as an image into `docs/architecture.png`).
7. How to run and deploy (`pnpm install`, `pnpm cdk deploy`, `pnpm seed`).
8. **AI coding tools disclosure:** Claude Code (list what it was used for). Add any other tool used.
9. Team and links.

## Submission checklist (do this before the deadline, not at it)

- [ ] Repo visibility set to public, no secrets in history (`git log -p | grep -i "AKIA\|secret"`; rotate anything found).
- [ ] `.env.example` only, no `.env` committed.
- [ ] Live URL works logged out and in demo mode.
- [ ] Video uploaded and link tested in a private window.
- [ ] README has the AWS table, architecture image, proof script output.
- [ ] AI tools disclosure present.
- [ ] Submission form filled and confirmation saved.
- [ ] Re-read the official brief one last time against [01-problem-and-rules.md](01-problem-and-rules.md).
