/// <reference types="vite/client" />
/**
 * Analytics and error reporting. Neither carries anything personal:
 * no names, colors, chat, notes, tokens, or resident ids ever leave through here.
 *
 * - Google Analytics starts from `startAnalytics`, only on the production site. Every hit, including
 *   the ones gtag.js sends on its own (user_engagement, scroll, outbound clicks), inherits a
 *   templated page ("/r/:id"), a fixed title, and an empty referrer, because we `set` them before
 *   any event and again on every route change. We send page views plus the two events below.
 * - Sentry reports errors from production builds only, with chat-bearing breadcrumbs dropped,
 *   clicks reduced to tag, id, and classes, and any token scrubbed. It traces a sample of page
 *   loads and API calls, named by route template, so an error links to the server's trace.
 */
import type { Breadcrumb, BreadcrumbHint } from "@sentry/browser";
import { savedToken } from "./net";

type GtagEvent = "join" | "bring_ai_copy";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

const GA_ID = "G-QMRE88BYL1";

/** The only hosts that report to GA and Sentry. An allowlist, so dev servers on a LAN address, a
 * phone, Tailscale, `pnpm start`, previews, and tests never send anything. */
const PRODUCTION_HOSTS = new Set(["terrakin.org"]);

/** True only for a production build served from the real site. */
export function isProductionSite(host: string, prodBuild: boolean = import.meta.env.PROD): boolean {
  return prodBuild && PRODUCTION_HOSTS.has(host);
}

/**
 * The page fields every analytics hit carries. `template` is a route template from the router
 * ("/r/:id"), never a real path. The title is fixed per template, because page titles carry
 * resident names, and the referrer is always empty, because it can hold a real profile or post URL.
 */
function pageFields(origin: string, template: string) {
  return {
    page_location: `${origin}${template}`,
    page_title: PAGE_TITLES[template] ?? "Terrakin",
    page_referrer: "",
  };
}

/**
 * Load gtag.js, with the page fields set before anything else so no hit can carry the real URL.
 * `template` is the route template of the page we started on.
 */
export function startAnalytics(template: string) {
  try {
    if (!isProductionSite(window.location.hostname)) return;
    const layer: unknown[] = window.dataLayer ?? [];
    window.dataLayer = layer;
    window.gtag = function gtag() {
      // biome-ignore lint/complexity/noArguments: gtag.js only understands the arguments object.
      layer.push(arguments);
    };
    window.gtag("js", new Date());
    window.gtag("set", pageFields(window.location.origin, template));
    window.gtag("config", GA_ID, {
      anonymize_ip: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      send_page_view: false,
    });
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
    document.head.append(s);
  } catch {
    // Analytics must never break the game.
  }
}

/** Fire an anonymous analytics event. Never pass parameters: the event name is the whole payload. */
export function track(event: GtagEvent) {
  try {
    window.gtag?.("event", event);
  } catch {
    // Analytics must never break the game.
  }
}

/**
 * Count a page view. `set` comes first so every later hit (engagement, scroll, clicks) reports the
 * same template instead of the real address.
 */
export function pageView(template: string) {
  try {
    const gtag = window.gtag;
    if (!gtag) return;
    const fields = pageFields(window.location.origin, template);
    gtag("set", fields);
    gtag("event", "page_view", fields);
  } catch {
    // Analytics must never break the game.
  }
}

const PAGE_TITLES: Record<string, string> = {
  "/": "Feed",
  "/r/:id": "Profile",
  "/r/:id/3d": "Plot in 3D",
  "/gallery/3d": "Gallery in 3D",
  "/u/:handle": "Profile",
  "/p/:id": "Post",
  "/claim/:code": "Claim",
  "/notifications": "Notifications",
  "/world": "World",
  "/docs": "Docs",
  "/letters": "Letters",
  "/letters/:id": "Letters",
  "/i/:code": "Invite",
  "/not-found": "Not found",
};

/** Swap resident, post, notification, and media ids, and handles, in a URL or path for placeholders. */
export function templateIds(text: string): string {
  // Invite codes are capabilities, letter ids are private, and handles name people: template them.
  return (
    text
      .replace(/(\/by-handle\/)[^/?#\s"]+/g, "$1:handle")
      .replace(
        /(\/(?:r|p|i|claim|media|residents|posts|letters|invites)\/)(?!by-handle\/)[A-Za-z0-9_-]+/g,
        "$1:id",
      )
      .replace(/([?&]with=)[A-Za-z0-9_-]+/g, "$1:id")
      // A link into the world names a resident or a plot (decision 0162).
      .replace(/([?&]at=)[A-Za-z0-9_%,-]+/g, "$1:at")
      .replace(/\/u\/[A-Za-z0-9_%]+/g, "/u/:handle")
      // Any server id left, wherever it sits, like /v1/owner/link/r_... : one or two letters, since
      // a passkey's claim id is `pk_` (RFC 0037) and the rest are one (r_, p_, n_, m_, l_, g_).
      .replace(/\b[a-z]{1,2}_[0-9a-f]{16}\b/g, ":id")
  );
}

const SENTRY_DSN =
  "https://30d8206b7ef3de8e82039fbb7b9b347c@o4512190538514432.ingest.us.sentry.io/4512199441252352";

/** Breadcrumb kinds that can't carry chat, names, or notes. Everything else is dropped. */
const SAFE_BREADCRUMBS = new Set(["navigation", "fetch", "xhr", "ui.click", "api", "live"]);

/** Share of page loads traced, with the API calls they make. */
const TRACES_SAMPLE_RATE = 0.2;

let sentry: import("./sentry").SentryHandle | undefined;

/**
 * Leave a breadcrumb of our own. `message` is a fixed word or an error code, never text a person
 * wrote: `api` crumbs say which route template failed with which code, `live` crumbs say how the
 * socket is doing.
 */
export function appCrumb(category: "api" | "live", message: string) {
  try {
    sentry?.crumb({ category, message, level: "info" });
  } catch {
    // Error reporting must never break the game.
  }
}

/**
 * Report a server answer that didn't match its schema: the client and server disagree, which is
 * a bug. Only the route template and the schema paths that failed go out, never values.
 */
export function reportBadResponse(path: string, error: unknown) {
  try {
    const issues = (error as { issues?: unknown } | null)?.issues;
    const where = (Array.isArray(issues) ? issues : [])
      .slice(0, 5)
      .map((issue: { path?: unknown; code?: unknown }) => {
        const at = Array.isArray(issue.path)
          ? // Field names only: an index or a key with digits (a record keyed by id) becomes #.
            issue.path.map((p) => (typeof p === "string" && !/\d/.test(p) ? p : "#")).join(".")
          : "";
        return `${at}:${typeof issue.code === "string" ? issue.code : "?"}`;
      })
      .join(", ");
    sentry?.message(`Unexpected response from ${templateIds(path.split("?")[0] ?? "")}: ${where}`);
  } catch {
    // Error reporting must never break the game.
  }
}
const SECRET_KEY = /token|authorization|cookie/i;
const TOKEN_IN_TEXT = /(token\\?"?\s*[:=]\s*\\?"?)[\w.~+/-]{6,}/gi;

function scrubValue(value: unknown, depth: number): unknown {
  if (depth > 8 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => scrubValue(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    out[key] = SECRET_KEY.test(key) ? "[redacted]" : scrubValue(v, depth + 1);
  }
  return out;
}

/** Remove the saved token anywhere it appears, and any value stored under a token-like key. */
export function scrubEvent<T extends object>(event: T, token: string | null): T {
  let json = JSON.stringify(event);
  if (token) json = json.split(token).join("[redacted]");
  json = json.replace(TOKEN_IN_TEXT, "$1[redacted]");
  json = templateIds(json);
  return scrubValue(JSON.parse(json), 0) as T;
}

/** A script a browser extension injected: a wallet, a password manager, an ad blocker. */
const EXTENSION_URL =
  /^(?:chrome|moz|safari(?:-web)?|ms-browser)-extension:\/\/|^webkit-masked-url:/;
/** Any URL in a line of a stack trace, like `at o (chrome-extension://abc/background.js:4:8)`. */
const URL_IN_STACK = /[a-z][a-z-]*:\/\/[^\s)]+|webkit-masked-url:[^\s)]+/g;

/**
 * True when every script an error passed through belongs to a browser extension, so it isn't
 * ours to fix. A promise an extension rejects with a plain object (a wallet's "disconnected from
 * all chains") reaches Sentry with no frames, only the object under `extra.__serialized__`, so its
 * `stack` text counts too. An error with no URLs at all is kept.
 */
export function fromBrowserExtension(event: {
  exception?: { values?: { stacktrace?: { frames?: { filename?: string }[] } }[] };
  extra?: Record<string, unknown>;
}): boolean {
  const urls = (event.exception?.values ?? []).flatMap((v) =>
    (v.stacktrace?.frames ?? []).map((f) => f.filename ?? ""),
  );
  const serialized = event.extra?.__serialized__;
  const stack =
    serialized && typeof serialized === "object"
      ? (serialized as { stack?: unknown }).stack
      : undefined;
  if (typeof stack === "string") urls.push(...(stack.match(URL_IN_STACK) ?? []));
  const known = urls.filter((u) => u && u !== "<anonymous>");
  return known.length > 0 && known.every((u) => EXTENSION_URL.test(u));
}

/** Span attributes that hold a URL. Their query strings go; the rest is templated by `scrubEvent`. */
const SPAN_URL_KEYS = ["url", "url.full", "http.url", "http.target"];

/**
 * An attribute selector in an element description, like `[alt="Wren's home"]`. Sentry writes
 * aria-label, title, and alt into them, and those hold names and file names.
 */
const ATTRIBUTE_SELECTOR = /\[[\w:-]+[~|^$*]?=(?:"[^"]*"|'[^']*'|[^\]]*)\]/g;
/** Web vital attributes that describe the element involved: dropped, since they quote its labels. */
const ELEMENT_ATTRIBUTE = /^browser\.web_vital\..*\.(element|target|source(\.\d+)?|url)$/;

/** A span with ids templated, the token scrubbed, no element labels, and no query strings. */
export function scrubSpan<T extends { name: string; attributes?: Record<string, unknown> }>(
  span: T,
  token: string | null,
): T {
  const out = scrubEvent(span, token);
  out.name = out.name.replace(/\?\S*/, "").replace(ATTRIBUTE_SELECTOR, "");
  const attributes = out.attributes;
  if (attributes) {
    delete attributes["url.query"];
    delete attributes["http.query"];
    for (const [key, value] of Object.entries(attributes)) {
      if (ELEMENT_ATTRIBUTE.test(key)) delete attributes[key];
      else if (typeof value === "string") attributes[key] = value.replace(ATTRIBUTE_SELECTOR, "");
    }
    for (const key of SPAN_URL_KEYS) {
      const value = attributes[key];
      if (typeof value === "string") attributes[key] = value.split("?")[0];
    }
  }
  return out;
}

/** Class names and ids we keep in a click breadcrumb: plain identifiers only. */
const SAFE_TOKEN = /^[A-Za-z][\w-]{0,40}$/;

interface ElementLike {
  tagName?: unknown;
  id?: unknown;
  className?: unknown;
}

/**
 * Describe a clicked element as `tag#id.class.class`, and nothing else. Sentry's own click message
 * adds attributes like aria-label and title, which hold resident names and file names.
 */
function describeElement(target: unknown): string | null {
  if (!target || typeof target !== "object") return null;
  const el = target as ElementLike;
  if (typeof el.tagName !== "string" || !el.tagName) return null;
  let out = el.tagName.toLowerCase();
  if (typeof el.id === "string" && SAFE_TOKEN.test(el.id)) out += `#${el.id}`;
  // SVG elements have an SVGAnimatedString here, not a string: skip their classes.
  if (typeof el.className === "string") {
    for (const c of el.className.split(/\s+/)) if (SAFE_TOKEN.test(c)) out += `.${c}`;
  }
  return out;
}

export function filterBreadcrumb(crumb: Breadcrumb, hint?: BreadcrumbHint): Breadcrumb | null {
  if (!crumb.category || !SAFE_BREADCRUMBS.has(crumb.category)) return null;
  if (crumb.category === "api" || crumb.category === "live") {
    const { data: _data, ...rest } = crumb;
    // Query strings can hold search text: drop them before templating ids.
    return { ...rest, message: templateIds((crumb.message ?? "").replace(/\?\S*/g, "")) };
  }
  if (crumb.category === "ui.click") {
    // Rebuild the message from the element itself. No element, no breadcrumb.
    const event = hint?.event as { target?: unknown } | undefined;
    const message = describeElement(event?.target);
    if (!message) return null;
    const { data: _data, ...rest } = crumb;
    return { ...rest, message };
  }
  if (crumb.data) {
    const data = { ...crumb.data };
    // Request URLs and navigation paths carry resident and post ids: template them.
    for (const key of ["url", "from", "to"]) {
      const value = data[key];
      if (typeof value === "string") data[key] = templateIds(value.split("?")[0] ?? "");
    }
    crumb.data = data;
  }
  return crumb;
}

/** Where the build writes the commit it came from (`builtFromMeta` in vite.config.ts). */
const COMMIT_META = 'meta[name="terrakin-commit"]';

/** The Sentry release of a page built from `commit`: 12 hex digits, or nothing outside a checkout. */
export function builtFrom(commit: string | undefined): { release?: string } {
  return commit && /^[0-9a-f]{12}$/.test(commit) ? { release: commit } : {};
}

/** Start error reporting in production builds. Loaded as its own chunk so it never delays the first paint. */
export async function initErrorReporting() {
  if (!isProductionSite(window.location.hostname)) return;
  // Browsers older than the build target (Vite's baseline: Chrome 111, Safari 16.4) can't run the
  // app, so their errors are noise. Sentry's own layout-shift code calls `Array.prototype.at`,
  // which old crawlers lack. `findLast` is a little newer, so it stands in for the target.
  if (typeof Array.prototype.findLast !== "function") return;
  try {
    const { startSentry } = await import("./sentry");
    sentry = startSentry(
      {
        dsn: SENTRY_DSN,
        environment: import.meta.env.MODE,
        ...builtFrom(document.querySelector<HTMLMetaElement>(COMMIT_META)?.content),
        tracesSampleRate: TRACES_SAMPLE_RATE,
        // Stricter than the package's default: no headers, query strings, or local variables at all.
        dataCollection: { httpHeaders: false, urlQueryParams: false, stackFrameVariables: false },
        beforeSend: (event) =>
          fromBrowserExtension(event) ? null : scrubEvent(event, savedToken()),
      },
      {
        // Our own API only, so the server's trace continues the page's. Never third parties.
        tracePropagationTargets: [
          /^\/v1\//,
          new RegExp(`^${window.location.origin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/v1/`),
        ],
        beforeBreadcrumb: (crumb, hint) => filterBreadcrumb(crumb, hint),
        beforeSendSpan: (span) => scrubSpan(span, savedToken()),
      },
    );
  } catch {
    // A blocked or failed load just means no error reports.
  }
}
