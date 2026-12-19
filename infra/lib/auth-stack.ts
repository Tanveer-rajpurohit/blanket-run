import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import { CfnUserPoolGroup, StringAttribute, UserPool, UserPoolClient } from "aws-cdk-lib/aws-cognito";
import { Architecture, Runtime } from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import { RetentionDays } from "aws-cdk-lib/aws-logs";
import type { Construct } from "constructs";
import { fileURLToPath } from "node:url";

const presignupEntry = fileURLToPath(new URL("../../apps/backend/src/auth/presignup.ts", import.meta.url));

/** Cognito accounts. People pick donor, driver or place; only the team's group makes a coordinator. */
export class AuthStack extends Stack {
  readonly userPool: UserPool;
  readonly userPoolClient: UserPoolClient;

  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const presignup = new NodejsFunction(this, "PreSignUpFunction", {
      entry: presignupEntry,
      handler: "presignup",
      runtime: Runtime.NODEJS_22_X,
      architecture: Architecture.ARM_64,
      timeout: Duration.seconds(5),
      logRetention: RetentionDays.ONE_WEEK,
      bundling: { minify: true, target: "node22" },
    });

    this.userPool = new UserPool(this, "UserPool", {
      userPoolName: "blanket-run",
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      standardAttributes: {
        email: { required: true, mutable: true },
        fullname: { required: false, mutable: true },
      },
      // Immutable, so a signed-in user cannot change their own role later.
      customAttributes: { role: new StringAttribute({ mutable: false }) },
      // Length over symbol rules, the same rule the sign-up form shows.
      passwordPolicy: { minLength: 8, requireDigits: false, requireLowercase: false, requireUppercase: false, requireSymbols: false },
      lambdaTriggers: { preSignUp: presignup },
      removalPolicy: RemovalPolicy.DESTROY,
    });

    this.userPoolClient = this.userPool.addClient("WebClient", {
      generateSecret: false,
      authFlows: { userPassword: true },
      preventUserExistenceErrors: true,
      // The web keeps only this token, so it has to last a night of deliveries.
      idTokenValidity: Duration.hours(12),
    });

    new CfnUserPoolGroup(this, "CoordinatorGroup", {
      userPoolId: this.userPool.userPoolId,
      groupName: "coordinator",
      description: "The Blanket Run team",
    });

    new CfnOutput(this, "UserPoolId", { value: this.userPool.userPoolId });
    new CfnOutput(this, "UserPoolClientId", { value: this.userPoolClient.userPoolClientId });
  }
}
