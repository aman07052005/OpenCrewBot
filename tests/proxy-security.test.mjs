import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server.js";
import { config, proxy } from "../src/proxy.ts";

const HOST = "demo.example";

function withProxyEnv(values, run) {
  const keys = ["OPENCREWBOT_ALLOWED_HOSTS", "OPENCREWBOT_PUBLIC_DEMO", "OPENCREWBOT_PUBLIC_ORIGIN"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) {
    if (key in values) process.env[key] = values[key];
    else delete process.env[key];
  }
  try { return run(); }
  finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

function request(path, { method = "GET", headers = {} } = {}) {
  return new NextRequest(`https://${HOST}${path}`, { method, headers: { host: HOST, ...headers } });
}

test("proxy covers pages and APIs while external GET navigation remains available", () => {
  assert.equal(config.matcher, "/((?!_next/static|_next/image|favicon.ico).*)");
  withProxyEnv({ OPENCREWBOT_ALLOWED_HOSTS: HOST }, () => {
    const response = proxy(request("/", {
      headers: { origin: "https://outside.example", "sec-fetch-site": "cross-site" },
    }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-middleware-next"), "1");
  });
});

test("page-level Server Action POSTs remain protected in private and public-demo modes", () => {
  withProxyEnv({ OPENCREWBOT_ALLOWED_HOSTS: HOST }, () => {
    const crossSiteAction = request("/", {
      method: "POST",
      headers: { "next-action": "action-id", origin: "https://outside.example", "sec-fetch-site": "cross-site" },
    });
    assert.equal(proxy(crossSiteAction).status, 403);

    const sameOriginAction = request("/", {
      method: "POST",
      headers: { "next-action": "action-id", origin: `https://${HOST}`, "sec-fetch-site": "same-origin" },
    });
    assert.equal(proxy(sameOriginAction).headers.get("x-middleware-next"), "1");

    process.env.OPENCREWBOT_PUBLIC_DEMO = "1";
    assert.equal(proxy(sameOriginAction).status, 403);
  });
});

test("API host and origin checks remain active, and public API requests get a visitor workspace", () => {
  withProxyEnv({ OPENCREWBOT_ALLOWED_HOSTS: HOST, OPENCREWBOT_PUBLIC_DEMO: "1" }, () => {
    const crossOriginApi = request("/api/bootstrap", {
      headers: { origin: "https://outside.example", "sec-fetch-site": "cross-site" },
    });
    assert.equal(proxy(crossOriginApi).status, 403);

    const allowedApi = proxy(request("/api/bootstrap", {
      headers: { origin: `https://${HOST}`, "sec-fetch-site": "same-origin" },
    }));
    assert.equal(allowedApi.status, 200);
    assert.equal(allowedApi.headers.get("x-middleware-next"), "1");
    assert.match(allowedApi.headers.get("set-cookie") ?? "", /opencrewbot_demo_visitor=.*HttpOnly/i);
    assert.match(allowedApi.headers.get("x-middleware-override-headers") ?? "", /x-opencrewbot-demo-visitor/i);

    const allowedMutation = proxy(request("/api/connections", {
      headers: { origin: `https://${HOST}`, "sec-fetch-site": "same-origin" },
    }));
    assert.equal(allowedMutation.status, 200);
    assert.match(allowedMutation.headers.get("set-cookie") ?? "", /opencrewbot_demo_visitor=.*HttpOnly/i);
    assert.match(allowedMutation.headers.get("x-middleware-override-headers") ?? "", /x-opencrewbot-demo-visitor/i);
  });
});
