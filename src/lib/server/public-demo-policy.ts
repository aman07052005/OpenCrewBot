/** Explicit HTTP surface available when the app is hosted as a public demo. */
export function isSafePageNavigation(method: string, pathname: string, hasNextAction: boolean): boolean {
  const isApi = pathname === "/api" || pathname.startsWith("/api/");
  return !isApi && (method === "GET" || method === "HEAD") && !hasNextAction;
}

export function isPublicDemoOperation(method: string, pathname: string): boolean {
  const isApi = pathname === "/api" || pathname.startsWith("/api/");
  return isApi && ["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method);
}
