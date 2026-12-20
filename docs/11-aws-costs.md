# 11 · AWS costs for the judging week

Checked 2026-12-20 against AWS's own pricing pages (links at the end). Region: Mumbai, `ap-south-1`. The deploying account is older than 12 months, so only the "Always Free" offers apply; everything else is paid from the hackathon credits.

**Estimate for one week of judging: about $1 to $3, all inside the credits.** The main variable is Amplify; check the plan shown when the app is created.

## Service by service

| Service | What we run | Free part (does not expire) | Paid beyond that | Week estimate |
|---|---|---|---|---|
| Lambda | API, claim sweeper (every minute), Cognito sign-up check. 512 MB, 15 s timeout | 1M requests and 400K GB-s per month | per request and GB-s | $0. The sweeper is about 10K runs a week. |
| DynamoDB | 1 table, 4 GSIs, Streams, on-demand, point-in-time backup | 25 GB storage | on-demand reads and writes; backup per GB | cents. The table is a few KB. |
| Cognito | 1 user pool (Essentials), coordinator group | 10,000 monthly active users per account | per user above that | $0 |
| API Gateway | HTTP API with JWT authorizer | none for this account (the 1M free calls were 12-month only) | about $1 per million calls | cents |
| S3 | 1 bucket for place photos, S3-managed encryption | none for this account | about $0.025 per GB-month, plus requests | cents |
| EventBridge | 1 scheduled rule for the sweeper | scheduled rules on the default bus | none | $0 |
| CloudWatch Logs | Lambda logs, kept 1 week | 5 GB ingestion, storage and queries per month | per GB above that | $0 |
| CloudFormation | what CDK deploys through | AWS resource types are free | only third-party resource types | $0 |
| Amplify Hosting | the Next.js web app (SSR compute) | none for this account | builds about $0.01 per minute on the Standard instance; requests, compute and data served | about $1 to $2 |
| Data out | pages and photos to browsers | 100 GB per month across services | per GB above that | $0 |

## Rules that keep the bill near zero

1. **No EC2, no NAT gateway, no load balancer.** Each bills every hour, used or not. The stack has none.
2. **Amplify build instance: Standard.** Large and XLarge cost 2.5 and 10 times more per minute. Builds run only on push.
3. **Log retention stays at one week** (`RetentionDays.ONE_WEEK` in `infra/lib`). Logs are kept rather than removed: Lambda writes them on its own, they cost $0 at our volume, and they are the only way to see a failure during judging.
4. **Base map stays on OpenFreeMap** (free, no key). Amazon Location map tiles would bill per tile request.
5. **No Cost Explorer API calls** from scripts: each one costs $0.01. Read the Billing console instead.
6. **A $20 monthly budget alert** on the account emails the owner long before the credits are at risk.
7. **After judging:** `pnpm --filter infra destroy` removes every resource (tables, bucket and pool are set to delete), then delete the Amplify app and the `claude` IAM access key.

## Not used, and why

| Service | Why not |
|---|---|
| EC2 | Bills hourly; Lambda already serves the API for free at this traffic. |
| DynamoDB Local or Cognito in Docker on AWS | Not the managed services the README names, and demo auth on a public URL lets anyone act as the team. |
| Amazon Location maps | Per-tile billing; OpenFreeMap is free and already styled. |
| Bedrock, Rekognition | No feature needs them, and a new feature on deadline day risks the flows that work. |

## Sources

- [Amazon Cognito pricing](https://aws.amazon.com/cognito/pricing/): 10,000 MAU free for Lite and Essentials, not limited to the 12-month term.
- [Amazon CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/): 5 GB of logs free.
- [AWS CloudFormation pricing](https://aws.amazon.com/cloudformation/pricing/): charges only for third-party resource types.
- [AWS Amplify Hosting pricing](https://aws.amazon.com/amplify/pricing/) and [build instances](https://docs.aws.amazon.com/amplify/latest/userguide/custom-build-instance.html).
- [Amplify support for Next.js](https://docs.aws.amazon.com/amplify/latest/userguide/ssr-Amplify-support.html): Next.js 15.5.15 and later; 16.2 or later recommended. We run 16.3.
