// Slice 7: Cognito sign-in protects every write.
// Imports of modules that do not exist yet are dynamic and inside each test,
// so a missing module fails that test and never the whole file.
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { anonymous, as, coordinator, startApi, unique } from "./_harness.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const backendSrc = (file) => pathToFileURL(path.join(root, "apps/backend/src", file)).href;
const infraLib = (file) => pathToFileURL(path.join(root, "infra/lib", file)).href;

let api;
before(async () => {
  api = await startApi();
});
after(() => api?.stop());

/** Runs `fn` with AUTH_MODE=cognito, as the deployed Lambda has it. */
async function inCognitoMode(fn) {
  const previous = process.env.AUTH_MODE;
  process.env.AUTH_MODE = "cognito";
  try {
    return await fn();
  } finally {
    process.env.AUTH_MODE = previous;
  }
}

const exported = async (file, name) => {
  const mod = await import(backendSrc(file));
  assert.equal(typeof mod[name], "function", `${file} should export ${name}`);
  return mod[name];
};

const claimsFor = (over = {}) => ({ sub: unique("sub"), name: "Dee Donor", email: "dee@example.org", "custom:role": "donor", ...over });

describe("token claims become an actor", () => {
  it("acts as the token's user id and name with the role the user picked", async () => {
    const identityFromClaims = await exported("auth/identity.ts", "identityFromClaims");
    const claims = claimsFor({ "custom:role": "volunteer" });
    const actor = await identityFromClaims(claims);
    assert.equal(actor.id, claims.sub);
    assert.equal(actor.name, "Dee Donor");
    assert.equal(actor.role, "volunteer");
  });

  it("falls back to the email when the token has no name", async () => {
    const identityFromClaims = await exported("auth/identity.ts", "identityFromClaims");
    const actor = await identityFromClaims(claimsFor({ name: undefined }));
    assert.equal(actor.name, "dee@example.org");
  });

  it("refuses a token with no user id", async () => {
    const identityFromClaims = await exported("auth/identity.ts", "identityFromClaims");
    await assert.rejects(identityFromClaims({ "custom:role": "donor" }), (e) => e.code === "UNAUTHENTICATED");
  });

  for (const [label, groups] of [
    ["a list", ["coordinator"]],
    ["a bracketed string", "[coordinator]"],
    ["a bracketed list of several groups", "[ops coordinator]"],
    ["a plain string", "coordinator"],
  ]) {
    it(`acts as a coordinator only for the coordinator group, given as ${label}`, async () => {
      const identityFromClaims = await exported("auth/identity.ts", "identityFromClaims");
      const actor = await identityFromClaims(claimsFor({ "cognito:groups": groups, "custom:role": undefined }));
      assert.equal(actor.role, "coordinator");
    });
  }

  it("parses the group claim in every form API Gateway sends", async () => {
    const parseGroups = await exported("auth/identity.ts", "parseGroups");
    assert.deepEqual(parseGroups(["a", "b"]), ["a", "b"]);
    assert.deepEqual(parseGroups("[a b]"), ["a", "b"]);
    assert.deepEqual(parseGroups("a"), ["a"]);
    assert.deepEqual(parseGroups(undefined), []);
  });

  it("never lets a sign-up pick coordinator through the role attribute", async () => {
    const identityFromClaims = await exported("auth/identity.ts", "identityFromClaims");
    await assert.rejects(identityFromClaims(claimsFor({ "custom:role": "coordinator" })), (e) => e.code === "FORBIDDEN");
    await assert.rejects(identityFromClaims(claimsFor({ "custom:role": "admin" })), (e) => e.code === "FORBIDDEN");
  });

  it("takes a place account's place only from its saved membership, ignoring any place id sent by the client", async () => {
    const identityFromClaims = await exported("auth/identity.ts", "identityFromClaims");
    const setMembership = await exported("auth/membership.ts", "setMembership");
    const claims = claimsFor({ "custom:role": "org", placeId: "evil-place", "custom:placeId": "evil-place" });
    const before = await identityFromClaims(claims);
    assert.equal(before.placeId, undefined);
    await setMembership(claims.sub, "my-own-place", "org");
    const after = await identityFromClaims(claims);
    assert.equal(after.placeId, "my-own-place");
  });
});

describe("the API in cognito mode", () => {
  it("acts as the user in the token, read from the API Gateway authorizer claims", async () => {
    const { handler } = await import(backendSrc("lambda.ts"));
    const claims = claimsFor({ "custom:role": "donor" });
    const res = await inCognitoMode(() =>
      handler({
        rawPath: "/api/session",
        headers: {},
        requestContext: { http: { method: "GET" }, authorizer: { jwt: { claims } } },
      }),
    );
    assert.equal(res.statusCode, 200);
    const { user } = JSON.parse(res.body);
    assert.ok(user, "the session names a user");
    assert.deepEqual([user.id, user.name, user.role], [claims.sub, "Dee Donor", "donor"]);
  });

  it("refuses the Demo identity header", async () => {
    await inCognitoMode(async () => {
      const res = await as("coordinator", "admin").post("orgs/listings", {});
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, "UNAUTHENTICATED");
      const session = await as("coordinator", "admin").get("session");
      assert.equal(session.body.user, null);
    });
  });

  it("refuses a write with no claims", async () => {
    const { handler } = await import(backendSrc("lambda.ts"));
    const res = await inCognitoMode(() =>
      handler({
        rawPath: "/api/offers",
        headers: {},
        body: "{}",
        requestContext: { http: { method: "POST" } },
      }),
    );
    assert.equal(res.statusCode, 401);
    assert.equal(JSON.parse(res.body).error.code, "UNAUTHENTICATED");
  });

  it("keeps the public reads open without a token", async () => {
    await inCognitoMode(async () => {
      for (const route of ["health", "board", "atlas", "pickups"])
        assert.equal((await anonymous().get(route)).status, 200, route);
    });
  });
});

describe("local runs keep the Demo identity", () => {
  it("accepts the Demo header when AUTH_MODE is demo", async () => {
    const res = await coordinator().get("session");
    assert.equal(res.status, 200);
    assert.equal(res.body.user.role, "coordinator");
  });
});

describe("sign-up", () => {
  const signUpEvent = (role) => ({
    request: { userAttributes: role === undefined ? { email: "a@b.org" } : { email: "a@b.org", "custom:role": role } },
    response: {},
  });

  for (const role of ["donor", "volunteer", "org"]) {
    it(`accepts a new ${role} account and confirms it`, async () => {
      const presignup = await exported("auth/presignup.ts", "presignup");
      const out = await presignup(signUpEvent(role));
      assert.equal(out.response.autoConfirmUser, true);
      assert.equal(out.response.autoVerifyEmail, true);
    });
  }

  for (const role of ["coordinator", "admin", undefined]) {
    it(`refuses a sign-up that asks for role ${role}`, async () => {
      const presignup = await exported("auth/presignup.ts", "presignup");
      await assert.rejects(Promise.resolve().then(() => presignup(signUpEvent(role))));
    });
  }
});

describe("team accounts", () => {
  it("can be created by the team without a sign-up role, unlike a self sign-up", async () => {
    const presignup = await exported("auth/presignup.ts", "presignup");
    const event = (triggerSource) => ({ triggerSource, request: { userAttributes: { email: "a@b.org" } }, response: {} });
    await presignup(event("PreSignUp_AdminCreateUser"));
    await assert.rejects(presignup(event("PreSignUp_SignUp")));
  });
});

describe("the deployed stacks", () => {
  /** Builds the stacks with aws-cdk-lib from infra/, skipping Lambda bundling. */
  async function synth() {
    const infraRequire = createRequire(path.join(root, "infra/package.json"));
    const cdk = await import(pathToFileURL(infraRequire.resolve("aws-cdk-lib")).href);
    const { Template, Match } = await import(pathToFileURL(infraRequire.resolve("aws-cdk-lib/assertions")).href);
    const { DataStack } = await import(infraLib("data-stack.ts"));
    const { AuthStack } = await import(infraLib("auth-stack.ts"));
    const { ApiStack } = await import(infraLib("api-stack.ts"));
    const app = new cdk.App({ context: { "aws:cdk:bundling-stacks": [] } });
    const env = { account: "000000000000", region: "ap-south-1" };
    const data = new DataStack(app, "Data", { env });
    const auth = new AuthStack(app, "Auth", { env });
    const apiStack = new ApiStack(app, "Api", { env, table: data.table, userPool: auth.userPool, userPoolClient: auth.userPoolClient });
    return { auth: Template.fromStack(auth), api: Template.fromStack(apiStack), Match };
  }

  it("has a Cognito user pool, an app client without a secret, a coordinator group and prints their ids", async () => {
    const { auth, Match } = await synth();
    auth.resourceCountIs("AWS::Cognito::UserPool", 1);
    auth.hasResourceProperties("AWS::Cognito::UserPoolClient", { GenerateSecret: false });
    auth.hasResourceProperties("AWS::Cognito::UserPoolGroup", { GroupName: "coordinator" });
    auth.hasResourceProperties("AWS::Cognito::UserPool", { LambdaConfig: { PreSignUp: Match.anyValue() } });
    assert.ok(Object.keys(auth.findOutputs("UserPoolId")).length === 1, "UserPoolId output");
    assert.ok(Object.keys(auth.findOutputs("UserPoolClientId")).length === 1, "UserPoolClientId output");
  });

  it("checks tokens at API Gateway on the proxy route and sets AUTH_MODE to cognito", async () => {
    const { api } = await synth();
    api.hasResourceProperties("AWS::ApiGatewayV2::Authorizer", { AuthorizerType: "JWT" });
    api.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: "ANY /api/{proxy+}", AuthorizationType: "JWT" });
    api.hasResourceProperties("AWS::Lambda::Function", {
      Environment: { Variables: { AUTH_MODE: "cognito" } },
    });
  });

  it("leaves the map, board, open pickups, suggestions and health check open", async () => {
    const { api } = await synth();
    const routes = api.findResources("AWS::ApiGatewayV2::Route");
    const byKey = Object.values(routes).map((r) => r.Properties);
    for (const key of ["GET /api/health", "GET /api/atlas", "GET /api/board", "GET /api/pickups", "GET /api/needs/{id}/suggestions"]) {
      const route = byKey.find((p) => p.RouteKey === key);
      assert.ok(route, `${key} is its own route`);
      assert.ok(!route.AuthorizerId && (route.AuthorizationType ?? "NONE") === "NONE", `${key} has no authorizer`);
    }
  });
});

describe("error bodies", () => {
  /** What a refusal may carry. Anything else (a stack, a table key, the table name) is a leak. */
  const ALLOWED = new Set(["code", "message", "fields"]);
  const LEAKS = [/\bat \S+:\d+/, /\bPK\b/, /\bSK\b/, /GSI\d/, /TableName/, /BlanketRun\w*Table/, /node_modules/, /\.ts:\d+/];

  function expectNoLeak(status, body) {
    assert.ok(status >= 400, `expected a refusal, got ${status}`);
    const error = body?.error;
    assert.ok(error && typeof error.code === "string" && typeof error.message === "string", JSON.stringify(body));
    for (const key of Object.keys(error)) assert.ok(ALLOWED.has(key), `unexpected key "${key}" in ${JSON.stringify(body)}`);
    assert.deepEqual(Object.keys(body), ["error"]);
    const text = JSON.stringify(body);
    for (const pattern of LEAKS) assert.doesNotMatch(text, pattern);
  }

  it("never leak internals on malformed JSON", async () => {
    const res = await fetch(`${api.url}/api/needs`, {
      method: "POST",
      headers: { authorization: "Demo coordinator:admin", "content-type": "application/json" },
      body: "{not json",
    });
    expectNoLeak(res.status, await res.json());
  });

  it("never leak internals on input that fails validation", async () => {
    const res = await coordinator().post("needs", { shelterId: "seva", kind: "blanket", size: "adult", total: -3, neededBy: "soon" });
    expectNoLeak(res.status, res.body);
  });

  it("never leak internals on an unknown route or a missing record", async () => {
    const missingRoute = await anonymous().get(`no-such-route-${unique("r")}`);
    expectNoLeak(missingRoute.status, missingRoute.body);
    const missingClaim = await as("volunteer", unique("driver")).post(`claims/${unique("claim")}/pickup`);
    expectNoLeak(missingClaim.status, missingClaim.body);
  });

  it("never leak internals when a write is refused", async () => {
    const res = await as("donor", unique("donor")).post("orgs/seva/approve");
    expectNoLeak(res.status, res.body);
  });
});
