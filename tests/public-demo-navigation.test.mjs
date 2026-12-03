import assert from "node:assert/strict";
import test from "node:test";
import { resolvePublicDemoDestination } from "../src/lib/shared/public-demo-navigation.ts";

const botIds = new Set(["a9000001", "a9000002"]);
const roomIds = new Set(["b9000001"]);
const runId = "123e4567-e89b-42d3-a456-426614174000";

test("public demo navigation allows only executions, skills and seeded profile IDs", () => {
  assert.deepEqual(resolvePublicDemoDestination("", botIds, roomIds), { view: "executions", runId: null, hash: "#executions" });
  assert.deepEqual(resolvePublicDemoDestination("#skills", botIds, roomIds), { view: "skills", hash: "#skills" });
  assert.deepEqual(resolvePublicDemoDestination(`#executions:${runId}`, botIds, roomIds), { view: "executions", runId, hash: `#executions:${runId}` });
  assert.deepEqual(resolvePublicDemoDestination("#agents/a9000001", botIds, roomIds), { view: "directory", kind: "bot", id: "a9000001", hash: "#agents/a9000001" });
  assert.deepEqual(resolvePublicDemoDestination("#rooms/b9000001", botIds, roomIds), { view: "directory", kind: "room", id: "b9000001", hash: "#rooms/b9000001" });
});

test("conversation routes, unsupported views, malformed IDs and bad encoding return to executions", () => {
  for (const hash of ["#dm:scout", "#room:studio", "#approvals", "#models", "#settings", "#agents/private", "#rooms/private", "#executions:not-a-run-id", "#agents/%E0%A4%A"]) {
    assert.deepEqual(resolvePublicDemoDestination(hash, botIds, roomIds), { view: "executions", runId: null, hash: "#executions" }, hash);
  }
});
