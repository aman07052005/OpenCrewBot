import type { Client } from "@libsql/client";
import { InputError } from "./errors.ts";

export const PUBLIC_DEMO_LIMITS = {
  runsPerVisitorPerHour: 10,
  runsAcrossVisitorsPerHour: 60,
  openRunsAcrossVisitors: 12,
} as const;

const HOUR_MS = 60 * 60 * 1000;

async function reserve(client: Client, scope: string, windowStart: number, limit: number): Promise<boolean> {
  const result = await client.execute({
    sql: `INSERT INTO public_demo_rate_limits (scope,window_start,request_count) VALUES (?,?,1)
          ON CONFLICT(scope,window_start) DO UPDATE SET request_count=request_count+1
          WHERE request_count < ? RETURNING request_count`,
    args: [scope, windowStart, limit],
  });
  return result.rows.length > 0;
}

/** Fixed UTC-hour counters enforce a per-session quota and an aggregate demo quota. */
export async function reservePublicDemoRun(client: Client, owner: string, now = Date.now()): Promise<void> {
  const windowStart = Math.floor(now / HOUR_MS);
  await client.execute({ sql: "DELETE FROM public_demo_rate_limits WHERE window_start < ?", args: [windowStart - 1] });
  if (!await reserve(client, `visitor:${owner}`, windowStart, PUBLIC_DEMO_LIMITS.runsPerVisitorPerHour)) {
    throw new InputError("This demo session has reached its limit of ten runs per hour.");
  }
  if (!await reserve(client, "global", windowStart, PUBLIC_DEMO_LIMITS.runsAcrossVisitorsPerHour)) {
    throw new InputError("The public demo has reached its hourly run limit. Please try again later.");
  }
}

export async function assertPublicDemoOpenRunCapacity(client: Client): Promise<void> {
  const result = await client.execute({
    sql: "SELECT COUNT(*) AS count FROM execution_runs WHERE public_demo_owner IS NOT NULL AND status IN ('pending','running','blocked')",
  });
  if (Number(result.rows[0]?.count ?? 0) >= PUBLIC_DEMO_LIMITS.openRunsAcrossVisitors) {
    throw new InputError("The public demo has reached its limit of twelve open runs. Complete or cancel a run before creating another.");
  }
}
