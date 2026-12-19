import { CfnOutput, Duration, Stack, type StackProps } from "aws-cdk-lib";
import { CorsHttpMethod, HttpApi, HttpMethod } from "aws-cdk-lib/aws-apigatewayv2";
import { HttpUserPoolAuthorizer } from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import type { IUserPool, IUserPoolClient } from "aws-cdk-lib/aws-cognito";
import type { Table } from "aws-cdk-lib/aws-dynamodb";
import { Rule, Schedule } from "aws-cdk-lib/aws-events";
import { LambdaFunction } from "aws-cdk-lib/aws-events-targets";
import { PolicyStatement } from "aws-cdk-lib/aws-iam";
import { Architecture, Runtime } from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import { RetentionDays } from "aws-cdk-lib/aws-logs";
import type { IBucket } from "aws-cdk-lib/aws-s3";
import type { Construct } from "constructs";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../../apps/backend/src/lambda.ts", import.meta.url));

export interface ApiStackProps extends StackProps {
  table: Table;
  userPool: IUserPool;
  userPoolClient: IUserPoolClient;
  /** Place photos. Without it the API refuses uploads. */
  photos?: IBucket;
}

/** Reads anyone may make without signing in. Everything else needs a Cognito token. */
const publicReads = [
  "/api/health",
  "/api/atlas",
  "/api/board",
  "/api/pickups",
  "/api/needs/{id}/suggestions",
];

/** HTTP API -> Lambda (the same router the local server runs) -> DynamoDB. */
export class ApiStack extends Stack {
  readonly api: HttpApi;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);
    const common = {
      entry,
      runtime: Runtime.NODEJS_22_X,
      architecture: Architecture.ARM_64,
      memorySize: 512,
      timeout: Duration.seconds(15),
      logRetention: RetentionDays.ONE_WEEK,
      bundling: { minify: true, sourceMap: true, target: "node22" },
      environment: {
        TABLE_NAME: props.table.tableName,
        AUTH_MODE: "cognito",
        LEASE_MINUTES: "45",
        NODE_OPTIONS: "--enable-source-maps",
      },
    } as const;

    const apiFn = new NodejsFunction(this, "ApiFunction", { ...common, handler: "handler" });
    const sweeperFn = new NodejsFunction(this, "SweeperFunction", {
      ...common,
      handler: "sweeper",
      timeout: Duration.seconds(60),
    });
    props.table.grantReadWriteData(apiFn);
    props.table.grantReadWriteData(sweeperFn);
    if (props.photos) {
      apiFn.addEnvironment("PHOTO_BUCKET", props.photos.bucketName);
      apiFn.addToRolePolicy(
        new PolicyStatement({ actions: ["s3:PutObject", "s3:GetObject"], resources: [props.photos.arnForObjects("orgs/*")] }),
      );
    }

    this.api = new HttpApi(this, "HttpApi", {
      apiName: "blanket-run",
      corsPreflight: {
        allowOrigins: ["*"],
        allowHeaders: ["authorization", "content-type"],
        allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.PATCH, CorsHttpMethod.OPTIONS],
        maxAge: Duration.hours(1),
      },
    });
    const integration = new HttpLambdaIntegration("ApiIntegration", apiFn);
    this.api.addRoutes({
      path: "/api/{proxy+}",
      methods: [HttpMethod.ANY],
      integration,
      authorizer: new HttpUserPoolAuthorizer("CognitoAuthorizer", props.userPool, {
        userPoolClients: [props.userPoolClient],
      }),
    });
    // Browsers send CORS preflights without a token, and ANY would otherwise demand one.
    this.api.addRoutes({ path: "/api/{proxy+}", methods: [HttpMethod.OPTIONS], integration });
    for (const path of publicReads) this.api.addRoutes({ path, methods: [HttpMethod.GET], integration });

    // Ghost-claim release: every minute, expire claims whose lease ran out.
    new Rule(this, "LeaseSweep", {
      schedule: Schedule.rate(Duration.minutes(1)),
      targets: [new LambdaFunction(sweeperFn)],
    });

    new CfnOutput(this, "ApiUrl", { value: this.api.apiEndpoint });
  }
}
