import { App } from "aws-cdk-lib";
import { ApiStack } from "../lib/api-stack.ts";
import { AuthStack } from "../lib/auth-stack.ts";
import { DataStack } from "../lib/data-stack.ts";

const app = new App();
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION ?? "ap-south-1",
};

const data = new DataStack(app, "BlanketRunData", { env });
const auth = new AuthStack(app, "BlanketRunAuth", { env });
new ApiStack(app, "BlanketRunApi", {
  env,
  table: data.table,
  userPool: auth.userPool,
  userPoolClient: auth.userPoolClient,
  photos: data.photos,
});
// Next: RealtimeStack (WebSocket, Streams fan-out), WorkflowStack (Step Functions).
