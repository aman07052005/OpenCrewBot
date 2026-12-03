/** Explicit HTTP surface available when the app is hosted as a public demo. */
export function isSafePageNavigation(method: string, pathname: string, hasNextAction: boolean): boolean {
  const isApi = pathname === "/api" || pathname.startsWith("/api/");
  return !isApi && (method === "GET" || method === "HEAD") && !hasNextAction;
}

export function isPublicDemoOperation(method: string, pathname: string): boolean {
  if (method === "GET" && ["/api/bootstrap", "/api/skills", "/api/execution-runs"].includes(pathname)) return true;
  if (method === "GET" && /^\/api\/execution-runs\/[0-9a-f-]{36}$/i.test(pathname)) return true;
  if (method === "POST" && pathname === "/api/execution-runs") return true;
  return method === "POST" && /^\/api\/execution-runs\/[0-9a-f-]{36}\/(?:start|cancel|tasks\/[0-9a-f-]{36}\/(?:approve|reject))$/i.test(pathname);
}
