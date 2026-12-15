import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

const workerSource = readFileSync(resolve(process.cwd(), "public/service-worker.js"), "utf8");

function createWorker(scope: string, fetchMock?: (request: Request | string) => Promise<any>) {
  const listeners = new Map<string, (event: any) => void>();
  const cachedUrls: string[] = [];
  const self = {
    registration: { scope },
    addEventListener: (type: string, listener: (event: any) => void) => listeners.set(type, listener),
    skipWaiting: async () => undefined,
  };
  vm.runInNewContext(workerSource, {
    self, URL, Promise, Set, Array, RegExp, Response, Request,
    caches: {
      open: async () => ({ match: async () => undefined, put: async (request: Request | string) => cachedUrls.push(typeof request === "string" ? request : request.url) }),
      keys: async () => [],
      delete: async () => true,
    },
    fetch: fetchMock ?? (async () => { throw new Error("offline test fetch"); }),
  });
  const worker = (request: { url: string; method?: string; mode?: string; headers?: string[] }) => {
    let handled = false;
    listeners.get("fetch")?.({
      request: {
        url: request.url,
        method: request.method ?? "GET",
        mode: request.mode ?? "cors",
        headers: { has: (name: string) => (request.headers ?? []).includes(name.toLowerCase()) },
      },
      respondWith: (response: Promise<unknown>) => {
        handled = true;
        void response.catch(() => undefined);
      },
    });
    return handled;
  };
  return {
    handles: worker,
    cachedUrls,
    install: async () => {
      let installWork: Promise<unknown> | undefined;
      listeners.get("install")?.({ waitUntil: (promise: Promise<unknown>) => { installWork = promise; } });
      await installWork;
    },
  };
}

describe("service worker cache boundary", () => {
  it("handles the app shell and compiled assets under a configured base path", () => {
    const worker = createWorker("https://mail.example.test/webmail/");
    expect(worker.handles({ url: "https://mail.example.test/webmail/", mode: "navigate" })).toBe(true);
    expect(worker.handles({ url: "https://mail.example.test/webmail/assets/app-abc123.js" })).toBe(true);
  });

  it.each([
    { label: "API", url: "https://mail.example.test/webmail/api/v1/webmail/messages" },
    { label: "attachment download", url: "https://mail.example.test/webmail/api/v1/webmail/attachments/att-1" },
    { label: "auth request", url: "https://mail.example.test/webmail/assets/user-specific.js", headers: ["authorization"] },
    { label: "cross-origin request", url: "https://cdn.example.test/webmail/assets/app.js" },
    { label: "out-of-scope path", url: "https://mail.example.test/api/v1/webmail/messages" },
    { label: "non-GET request", url: "https://mail.example.test/webmail/assets/upload", method: "POST" },
    { label: "tokenized static URL", url: "https://mail.example.test/webmail/assets/app.js?token=secret" },
    { label: "hostile app route", url: "https://mail.example.test/webmail/messages/attacker-controlled", mode: "navigate" },
  ])("does not intercept $label", ({ url, method, headers, mode }) => {
    const worker = createWorker("https://mail.example.test/webmail/");
    expect(worker.handles({ url, method, headers, mode })).toBe(false);
  });

  it("does not intercept its own script or byte-range media requests", () => {
    const worker = createWorker("https://mail.example.test/webmail/");
    expect(worker.handles({ url: "https://mail.example.test/webmail/service-worker.js" })).toBe(false);
    expect(worker.handles({ url: "https://mail.example.test/webmail/pwa/icons/icon-192.svg", headers: ["range"] })).toBe(false);
  });

  it("only precaches same-origin static references from the app shell", async () => {
    const requested: string[] = [];
    const worker = createWorker("https://mail.example.test/webmail/", async (request) => {
      const url = typeof request === "string" ? request : request.url;
      requested.push(url);
      return {
        ok: true,
        type: "basic",
        url,
        headers: { get: () => "" },
        clone() { return this; },
        async text() {
          return url.endsWith("/index.html")
            ? '<script src="https://cdn.example.test/webmail/assets/attacker.js"></script><script src="/webmail/assets/app.js"></script>'
            : "";
        },
      };
    });

    await worker.install();

    expect(requested).toContain("https://mail.example.test/webmail/assets/app.js");
    expect(requested).not.toContain("https://cdn.example.test/webmail/assets/attacker.js");
    expect(worker.cachedUrls).not.toContain("https://cdn.example.test/webmail/assets/attacker.js");
  });
});
