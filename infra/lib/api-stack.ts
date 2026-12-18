import { CfnOutput, Duration, Stack, type StackProps } from "aws-cdk-lib";
import { CorsHttpMethod, HttpApi, HttpMethod } from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import type { Table } from "aws-cdk-lib/aws-dynamodb";
import { Rule, Schedule } from "aws-cdk-lib/aws-events";
import { LambdaFunction } from "aws-cdk-lib/aws-events-targets";
import { Architecture, Runtime } from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import { RetentionDays } from "aws-cdk-lib/aws-logs";
import type { Construct } from "constructs";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../../apps/backend/src/lambda.ts", import.meta.url));

export interface ApiStackProps extends StackProps {
  table: Table;
}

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
        AUTH_MODE: "demo",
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

    this.api = new HttpApi(this, "HttpApi", {
      apiName: "blanket-run",
      corsPreflight: {
        allowOrigins: ["*"],
        allowHeaders: ["authorization", "content-type"],
        allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.PATCH, CorsHttpMethod.OPTIONS],
        maxAge: Duration.hours(1),
      },
    });
    this.api.addRoutes({
      path: "/api/{proxy+}",
      methods: [HttpMethod.ANY],
      integration: new HttpLambdaIntegration("ApiIntegration", apiFn),
    });

    // Ghost-claim release: every minute, expire claims whose lease ran out.
    new Rule(this, "LeaseSweep", {
      schedule: Schedule.rate(Duration.minutes(1)),
      targets: [new LambdaFunction(sweeperFn)],
    });

    new CfnOutput(this, "ApiUrl", { value: this.api.apiEndpoint });
  }
}
