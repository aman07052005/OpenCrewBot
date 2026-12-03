import { connection } from "next/server";
import { handle } from "@/lib/server/http";
import { integrationRegistry } from "@/lib/server/integrations";
export async function GET() {
  await connection(); return handle(async () => ({ integrations: await integrationRegistry() })); }
