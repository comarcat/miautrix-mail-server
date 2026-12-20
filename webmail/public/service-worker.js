const CACHE_PREFIX = "miautrix-webmail-static-";
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const scopeUrl = new URL(self.registration.scope);
const scopePath = scopeUrl.pathname.endsWith("/")
  ? scopeUrl.pathname
  : `${scopeUrl.pathname}/`;
const shellUrl = new URL("index.html", scopeUrl).href;

function relativePath(pathname) {
  if (!pathname.startsWith(scopePath)) return null;
  return pathname.slice(scopePath.length);
}

function isStaticPath(pathname) {
  const relative = relativePath(pathname);
  if (relative === null) return false;
  if (relative === "version.json") return false;
  return relative === "" ||
    relative === "index.html" ||
    relative === "manifest.webmanifest" ||
    relative === "favicon.svg" ||
    relative.startsWith("assets/") ||
    relative.startsWith("images/") ||
    relative.startsWith("pwa/");
}

function isSameOriginStaticUrl(url) {
  return url.origin === scopeUrl.origin && isStaticPath(url.pathname);
}

function isCacheableRequest(request) {
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== scopeUrl.origin) return false;
  if (url.search) return false;
  if (request.headers.has("authorization") || request.headers.has("range")) return false;
  if (url.pathname === new URL("service-worker.js", scopeUrl).pathname) return false;
  return isStaticPath(url.pathname);
}

function isCacheableResponse(response, requestedUrl) {
  if (!response.ok || response.type !== "basic") return false;
  const finalUrl = response.url || requestedUrl;
  if (requestedUrl && new URL(requestedUrl).origin !== scopeUrl.origin) return false;
  if (finalUrl && new URL(finalUrl).origin !== scopeUrl.origin) return false;
  const cacheControl = response.headers.get("cache-control") ?? "";
  const vary = response.headers.get("vary") ?? "";
  return !/\b(?:private|no-store)\b/i.test(cacheControl) && vary.trim() !== "*";
}

async function fetchAndCache(request, cache) {
  const response = await fetch(request);
  if (isCacheableResponse(response, request.url)) await cache.put(request, response.clone());
  return response;
}

async function precacheAppShell(cache) {
  const response = await fetch(shellUrl, { cache: "no-cache", credentials: "same-origin" });
  if (!isCacheableResponse(response, shellUrl)) return;
  await cache.put(shellUrl, response.clone());
  const html = await response.text();
  const references = Array.from(html.matchAll(/(?:src|href)=["']([^"']+)["']/gi), (match) => match[1]);
  const staticUrls = new Set();

  for (const reference of references) {
    try {
      const url = new URL(reference, shellUrl);
      if (isSameOriginStaticUrl(url) && url.href !== shellUrl) staticUrls.add(url.href);
    } catch {
      // Ignore malformed, data and unsupported references in the shell markup.
    }
  }

  for (const assetUrl of [...staticUrls]) {
    const assetRequest = new Request(assetUrl, { credentials: "same-origin" });
    const assetResponse = await fetch(assetRequest);
    if (!isCacheableResponse(assetResponse, assetUrl)) continue;
    await cache.put(assetRequest, assetResponse.clone());
    if (!assetUrl.toLowerCase().endsWith(".css")) continue;

    const css = await assetResponse.text();
    const cssReferences = Array.from(css.matchAll(/url\(\s*["']?([^)'"\s]+)["']?\s*\)/gi), (match) => match[1]);
    for (const reference of cssReferences) {
      try {
        const url = new URL(reference, assetUrl);
        if (!isSameOriginStaticUrl(url) || staticUrls.has(url.href)) continue;
        staticUrls.add(url.href);
        const fontRequest = new Request(url.href, { credentials: "same-origin" });
        const fontResponse = await fetch(fontRequest);
        if (isCacheableResponse(fontResponse, url.href)) await cache.put(fontRequest, fontResponse.clone());
      } catch {
        // Ignore cross-origin and malformed CSS resources.
      }
    }
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      await precacheAppShell(cache);
    } catch {
      // A failed shell fetch must not prevent the app from loading online.
    }
    if (!self.registration.active) await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (!isCacheableRequest(request)) return;
  const url = new URL(request.url);
  const isShellNavigation = request.mode === "navigate" &&
    (url.pathname === scopePath || url.pathname === `${scopePath}index.html`);

  if (request.mode === "navigate") {
    if (!isShellNavigation) return;
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (isCacheableResponse(response, shellUrl)) await cache.put(shellUrl, response.clone());
        return response;
      } catch {
        return (await cache.match(shellUrl)) ?? Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      return await fetchAndCache(request, cache);
    } catch {
      return Response.error();
    }
  })());
});
