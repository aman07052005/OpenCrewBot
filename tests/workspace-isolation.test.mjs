import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

test("visitor storage paths, memory files, and live events remain in separate workspaces", async (t) => {
  const root = mkdtempSync(join(process.cwd(), ".workspace-isolation-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const previousDir = process.env.OPENCREWBOT_DATA_DIR;
  const previousPublic = process.env.OPENCREWBOT_PUBLIC_DEMO;
  process.env.OPENCREWBOT_DATA_DIR = root;
  process.env.OPENCREWBOT_PUBLIC_DEMO = "1";
  t.after(() => {
    if (previousDir === undefined) delete process.env.OPENCREWBOT_DATA_DIR;
    else process.env.OPENCREWBOT_DATA_DIR = previousDir;
    if (previousPublic === undefined) delete process.env.OPENCREWBOT_PUBLIC_DEMO;
    else process.env.OPENCREWBOT_PUBLIC_DEMO = previousPublic;
  });

  const [{ withVisitorWorkspace, workspaceDataDir }, bus] = await Promise.all([
    import("../src/lib/server/workspace-context.ts"),
    import("../src/lib/server/bus.ts"),
  ]);
  const a = "123e4567-e89b-42d3-a456-426614174010";
  const b = "123e4567-e89b-42d3-a456-426614174020";
  const received = { a: 0, b: 0 };
  let unsubscribeA;
  let unsubscribeB;

  const pathA = await withVisitorWorkspace(a, async () => {
    unsubscribeA = bus.subscribe(() => { received.a++; });
    const path = workspaceDataDir();
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, "opencrewbot.db"), "visitor A only");
    mkdirSync(join(path, "workspaces", "scout"), { recursive: true });
    writeFileSync(join(path, "workspaces", "scout", "MEMORY.md"), "visitor A memory");
    return path;
  });
  const pathB = await withVisitorWorkspace(b, async () => {
    unsubscribeB = bus.subscribe(() => { received.b++; });
    const path = workspaceDataDir();
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, "opencrewbot.db"), "visitor B only");
    mkdirSync(join(path, "workspaces", "scout"), { recursive: true });
    writeFileSync(join(path, "workspaces", "scout", "MEMORY.md"), "visitor B memory");
    return path;
  });

  assert.notEqual(pathA, pathB);
  assert.equal(readFileSync(join(pathA, "opencrewbot.db"), "utf8"), "visitor A only");
  assert.equal(readFileSync(join(pathB, "opencrewbot.db"), "utf8"), "visitor B only");
  assert.equal(readFileSync(join(pathA, "workspaces", "scout", "MEMORY.md"), "utf8"), "visitor A memory");
  assert.equal(readFileSync(join(pathB, "workspaces", "scout", "MEMORY.md"), "utf8"), "visitor B memory");
  assert.equal(existsSync(join(pathA, "workspaces", "quill", "MEMORY.md")), false);
  await withVisitorWorkspace(a, async () => bus.publish({ type: "connections-changed" }));
  assert.deepEqual(received, { a: 1, b: 0 });
  delete process.env.OPENCREWBOT_PUBLIC_DEMO;
  assert.equal(await withVisitorWorkspace(undefined, async () => workspaceDataDir()), root);
  process.env.OPENCREWBOT_PUBLIC_DEMO = "1";

  unsubscribeA();
  unsubscribeB();
});
