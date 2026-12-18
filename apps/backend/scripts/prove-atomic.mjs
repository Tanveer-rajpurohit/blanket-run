// Fires concurrent claims at a running API and checks nothing is oversold.
// Usage: pnpm --filter backend prove-atomic   (API_URL defaults to local)
const API = (process.env.API_URL || "http://127.0.0.1:3002").replace(/\/$/, "") + "/api";
const CONCURRENCY = Number(process.env.CONCURRENCY || 20);
const run = Math.random().toString(36).slice(2, 7);

const call = async (who, method, path, body) => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "content-type": "application/json", authorization: `Demo ${who}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};
const admin = "coordinator:admin";
const later = new Date(Date.now() + 6 * 36e5).toISOString();
let failed = false;
const check = (ok, label) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failed = true;
};

async function world(tag, stock, total) {
  const pointId = `proof-${run}-${tag}-pt`;
  const shelterId = `proof-${run}-${tag}-sh`;
  await call(admin, "POST", "/places", { type: "POINT", id: pointId, name: `Proof point ${tag}`, area: "Test", lat: 28.55, lon: 77.2 });
  await call(admin, "POST", "/places", { type: "SHELTER", id: shelterId, name: `Proof shelter ${tag}`, area: "Test", lat: 28.6, lon: 77.25 });
  await call(admin, "POST", "/stock", { pointId, kind: "blanket", size: "adult", delta: stock });
  const need = (await call(admin, "POST", "/needs", { shelterId, kind: "blanket", size: "adult", total, neededBy: later })).body.need;
  return { pointId, shelterId, need };
}
const snapshot = async (w) => {
  const board = (await call(admin, "GET", "/board")).body;
  return {
    line: board.points.find((p) => p.id === w.pointId).stock[0],
    need: board.needs.find((n) => n.id === w.need.id),
  };
};
const fire = (w) =>
  Promise.all(
    Array.from({ length: CONCURRENCY }, (_, i) =>
      call(`volunteer:vol-${run}-${i}`, "POST", "/claims", {
        needId: w.need.id,
        pointId: w.pointId,
        qty: 1,
        idempotencyKey: crypto.randomUUID(),
      }),
    ),
  );
const tally = (rs) =>
  rs.reduce((t, r) => {
    const k = r.status === 201 ? "won" : r.body.error?.code ?? `HTTP ${r.status}`;
    t[k] = (t[k] || 0) + 1;
    return t;
  }, {});

console.log(`API ${API}, ${CONCURRENCY} volunteers per scenario\n`);

console.log("Scenario 1: the last 5 blankets, everyone tapping Claim at once");
const a = await world("a", 5, 100);
const ra = tally(await fire(a));
console.log("  results:", JSON.stringify(ra));
const sa = await snapshot(a);
check(ra.won === 5, "exactly 5 claims succeeded");
check(sa.line.qty === 0 && sa.line.reserved === 5, `stock is 0 available / 5 reserved (got ${sa.line.qty}/${sa.line.reserved})`);
check(sa.need.open === 95 && sa.need.claimed === 5, `need shows 95 open / 5 claimed (got ${sa.need.open}/${sa.need.claimed})`);

console.log("\nScenario 2: plenty of stock, shelter needs only 3");
const b = await world("b", 100, 3);
const rb = tally(await fire(b));
console.log("  results:", JSON.stringify(rb));
const sb = await snapshot(b);
check(rb.won === 3, "exactly 3 claims succeeded");
check(sb.line.qty === 97 && sb.line.reserved === 3, `stock is 97 available / 3 reserved (got ${sb.line.qty}/${sb.line.reserved})`);
check(sb.need.open === 0, `need has nothing left open (got ${sb.need.open})`);

console.log("\nScenario 3: one volunteer retries the same tap 10 times");
const c = await world("c", 10, 10);
const key = crypto.randomUUID();
const rc = await Promise.all(
  Array.from({ length: 10 }, () =>
    call(`volunteer:vol-${run}-x`, "POST", "/claims", { needId: c.need.id, pointId: c.pointId, qty: 2, idempotencyKey: key }),
  ),
);
const ids = new Set(rc.map((r) => r.body.claim?.id));
const sc = await snapshot(c);
check(ids.size === 1 && !ids.has(undefined), "all 10 requests returned the same claim");
check(sc.line.qty === 8 && sc.line.reserved === 2, `stock moved once (got ${sc.line.qty}/${sc.line.reserved})`);

console.log(failed ? "\nRESULT: FAILED" : "\nRESULT: no oversell, no double claim, no duplicate side effects");
process.exit(failed ? 1 : 0);
