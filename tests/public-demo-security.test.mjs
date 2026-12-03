import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@libsql/client";
import { migrateExecutionSchema } from "../src/lib/server/execution-schema.ts";
import { claimNextExecutionTask, createExecutionRun, getExecutionRun, listExecutionRuns, PUBLIC_DEMO_MAX_RUNNING_TASKS } from "../src/lib/server/execution-engine.ts";
import { isPublicDemoOperation } from "../src/lib/server/public-demo-policy.ts";
import { assertPublicDemoOpenRunCapacity, PUBLIC_DEMO_LIMITS, reservePublicDemoRun } from "../src/lib/server/public-demo-limits.ts";

const runId = "123e4567-e89b-42d3-a456-426614174000";
const taskId = "123e4567-e89b-42d3-a456-426614174001";

test("public visitor sessions can use the full API surface after visitor scoping", () => {
  const allowed = [
    ["GET", "/api/bootstrap"],
    ["GET", "/api/skills"],
    ["GET", "/api/execution-runs"],
    ["POST", "/api/execution-runs"],
    ["GET", `/api/execution-runs/${runId}`],
    ["POST", `/api/execution-runs/${runId}/start`],
    ["POST", `/api/execution-runs/${runId}/cancel`],
    ["POST", `/api/execution-runs/${runId}/tasks/${taskId}/approve`],
    ["POST", `/api/execution-runs/${runId}/tasks/${taskId}/reject`],
  ];
  for (const [method, path] of allowed) assert.equal(isPublicDemoOperation(method, path), true, `${method} ${path}`);

  const denied = [
    ["HEAD", "/api/bootstrap"],
    ["OPTIONS", "/api/execution-runs"],
    ["POST", "/login"],
    ["POST", "/apiary/bootstrap"],
  ];
  for (const [method, path] of denied) assert.equal(isPublicDemoOperation(method, path), false, `${method} ${path}`);
  for (const [method, path] of [
    ["GET", "/api/connections"], ["POST", "/api/connections/mcp"], ["GET", "/api/models/providers"],
    ["PATCH", "/api/models/providers/nebius"], ["POST", "/api/integrations/github"],
    ["POST", "/api/integrations/mcp/server/tool"], ["PUT", "/api/memory"],
    ["POST", `/api/execution-runs/${runId}/tasks`],
  ]) assert.equal(isPublicDemoOperation(method, path), true, `${method} ${path}`);
});

test("execution run history and detail are isolated by the public demo visitor owner", async (t) => {
  const client = createClient({ url: "file::memory:" });
  await migrateExecutionSchema(client);
  t.after(async () => client.close());
  const task = [{ key: "skill", title: "Synthetic calculation", agentId: "seed-agent" }];
  const a = await createExecutionRun(client, { name: "visitor A", executionMode: "mock", tasks: task }, undefined, "visitor-a");
  const b = await createExecutionRun(client, { name: "visitor B", executionMode: "mock", tasks: task }, undefined, "visitor-b");
  const legacy = await createExecutionRun(client, { name: "owner record", executionMode: "mock", tasks: task });

  assert.deepEqual((await listExecutionRuns(client, 20, 0, undefined, "visitor-a")).map((run) => run.id), [a.id]);
  assert.deepEqual((await listExecutionRuns(client, 20, 0, undefined, "visitor-b")).map((run) => run.id), [b.id]);
  assert.equal(await getExecutionRun(client, b.id, "visitor-a"), null);
  assert.equal(await getExecutionRun(client, legacy.id, "visitor-a"), null);
  assert.equal((await getExecutionRun(client, a.id, "visitor-a")).name, "visitor A");
});

test("public demo run quotas apply per visitor and across anonymous visitors", async (t) => {
  const client = createClient({ url: "file::memory:" });
  await migrateExecutionSchema(client);
  t.after(async () => client.close());
  const now = Date.UTC(2026, 0, 2, 10);

  for (let i = 0; i < PUBLIC_DEMO_LIMITS.runsPerVisitorPerHour; i++) await reservePublicDemoRun(client, "visitor-a", now);
  await assert.rejects(reservePublicDemoRun(client, "visitor-a", now), /ten runs per hour/);

  for (let i = 0; i < PUBLIC_DEMO_LIMITS.runsAcrossVisitorsPerHour - PUBLIC_DEMO_LIMITS.runsPerVisitorPerHour; i++) await reservePublicDemoRun(client, `visitor-${i}`, now);
  await assert.rejects(reservePublicDemoRun(client, "visitor-extra", now), /hourly run limit/);

  await reservePublicDemoRun(client, "visitor-next-window", now + 60 * 60 * 1000);
});

test("public demo open-run capacity aggregates visitors while excluding private runs", async (t) => {
  const client = createClient({ url: "file::memory:" });
  await migrateExecutionSchema(client);
  t.after(async () => client.close());
  const tasks = [{ key: "task", title: "Synthetic task", agentId: "seed-agent" }];
  for (let i = 0; i < PUBLIC_DEMO_LIMITS.openRunsAcrossVisitors; i++) {
    await createExecutionRun(client, { name: `Visitor run ${i}`, executionMode: "mock", tasks }, undefined, `visitor-${i}`);
  }
  await createExecutionRun(client, { name: "Private run", executionMode: "mock", tasks });
  await assert.rejects(assertPublicDemoOpenRunCapacity(client), /twelve open runs/);

  await client.execute("UPDATE execution_runs SET status='completed' WHERE public_demo_owner=?", ["visitor-0"]);
  await assert.doesNotReject(assertPublicDemoOpenRunCapacity(client));
});

test("anonymous demo execution has one aggregate running-task ceiling across visitors", async (t) => {
  const client = createClient({ url: "file::memory:" });
  await migrateExecutionSchema(client);
  t.after(async () => client.close());
  const previous = process.env.OPENCREWBOT_PUBLIC_DEMO;
  process.env.OPENCREWBOT_PUBLIC_DEMO = "1";
  t.after(() => {
    if (previous === undefined) delete process.env.OPENCREWBOT_PUBLIC_DEMO;
    else process.env.OPENCREWBOT_PUBLIC_DEMO = previous;
  });
  const input = { executionMode: "mock", tasks: [{ key: "task", title: "Bounded task", agentId: "seed-agent" }] };
  const occupied = [];
  for (let i = 0; i < PUBLIC_DEMO_MAX_RUNNING_TASKS - 1; i++) {
    const run = await createExecutionRun(client, { ...input, name: `Occupied ${i}` }, undefined, `visitor-${i}`);
    await client.execute("UPDATE execution_runs SET status='running' WHERE id=?", [run.id]);
    await client.execute("UPDATE execution_tasks SET status='running' WHERE id=?", [run.tasks[0].id]);
    occupied.push(run);
  }
  const first = await createExecutionRun(client, { ...input, name: "First waiting run" }, undefined, "visitor-first");
  await client.execute("UPDATE execution_runs SET status='running' WHERE id=?", [first.id]);
  const second = await createExecutionRun(client, { ...input, name: "Second waiting run" }, undefined, "visitor-second");
  await client.execute("UPDATE execution_runs SET status='running' WHERE id=?", [second.id]);

  const claims = await Promise.all([
    claimNextExecutionTask(client, first.id),
    claimNextExecutionTask(client, second.id),
  ]);
  assert.equal(claims.filter(Boolean).length, 1);
  const running = await client.execute(`SELECT COUNT(*) AS n FROM execution_tasks t JOIN execution_runs r ON r.id=t.run_id
    WHERE t.status='running' AND r.public_demo_owner IS NOT NULL`);
  assert.equal(Number(running.rows[0].n), PUBLIC_DEMO_MAX_RUNNING_TASKS);

  const privateRun = await createExecutionRun(client, { ...input, name: "Private execution" });
  await client.execute("UPDATE execution_runs SET status='running' WHERE id=?", [privateRun.id]);
  assert.ok(await claimNextExecutionTask(client, privateRun.id));

  await client.execute("UPDATE execution_tasks SET status='succeeded' WHERE id=?", [occupied[0].tasks[0].id]);
  const waiting = claims[0] ? second : first;
  assert.ok(await claimNextExecutionTask(client, waiting.id));
});
