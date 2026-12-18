# 01 · Problem and rules

> Event: **Winter Hacks 2026** (WeMakeDevs x AWS Builder Center), Dec 17-20, 2026. Event 03 of the Bharat Builds Tour.
> Confidence: `[secondhand]` = read from other participants' public repos, not from the official page. **Re-read the official brief once before submitting** and fix this file.

## The brief (one paragraph) `[secondhand]`

Winter donation drives pile up blankets and jackets at collection points while night shelters run short. Volunteers coordinate on WhatsApp. Nobody knows what each point has right now, two volunteers claim the same bundle so one shelter gets nothing, and a shelter's needs change mid-route and the update gets lost. Build a **live volunteer board** that matches donated blankets and jackets to shelter needs on cold nights.

## What it must do `[secondhand]`

- Collection points list live stock (blankets, jackets).
- Shelters post, edit and cancel what they need tonight.
- Volunteers see open pickups, claim one, mark it delivered or cancel it.
- Board updates live, no refresh.
- If a shelter changes a need after a claim, the volunteer is warned.

## The hard part (this is what judges look for)

Keeping stock correct when **two volunteers claim the same bundle at the same moment**, or a shelter's need changes mid-route. Every team answers with DynamoDB conditional writes. We must show it working in the demo (two tabs, same last bundle, exactly one wins) and we must be **better than the baseline**: lease expiry for ghost claims, idempotency, a visible audit trail.

## Rules we must satisfy `[secondhand]`

| Rule | Our answer |
|---|---|
| Must use AWS, and the demo must show it | Heavy AWS use, see [03-aws-architecture.md](03-aws-architecture.md). Show console + live app in the video. |
| Public GitHub repo | `wakeupguruu/blanket-run` is **private now**. Flip to public before submitting. |
| Live URL | Amplify Hosting. |
| Demo video under 3 min | Script in [06-demo-and-submission.md](06-demo-and-submission.md). |
| Writeup | Draft in [06-demo-and-submission.md](06-demo-and-submission.md). |
| Disclose AI coding tools used ("Section 03") | Claude Code. Keep a running list in the README. Do not forget. |

## Lesson from last time

Points were deducted for **not using enough AWS**. So the rule for this build is: every layer that can be an AWS managed service is one, and the demo shows each of them doing real work (not decoration). Padding with unused services is also risky if judges check; each service in the architecture has a job.

## Non-goals (do not spend time here)

- Payments, money donations, food/medicine/notebook inventory (one team drifted into this; it dilutes the story).
- Custom email/password auth. Cognito does it.
- Local Postgres, Docker, Prisma. We are DynamoDB-only.
- Multi-language, native apps, admin back-office beyond a simple coordinator view.
