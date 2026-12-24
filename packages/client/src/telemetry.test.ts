import { afterEach, describe, expect, it, vi } from "vitest";
import { populationLine } from "./landing";
import {
  builtFrom,
  filterBreadcrumb,
  fromBrowserExtension,
  isProductionSite,
  pageView,
  scrubEvent,
  scrubSpan,
  startAnalytics,
  templateIds,
} from "./telemetry";

describe("error reports carry nothing private", () => {
  it("names a build's release by its commit, whole through the scrubber", () => {
    const { release } = builtFrom("0123456789ab");
    expect(scrubEvent({ release }, "0123456789abcdef0123456789abcdef").release).toBe(
      "0123456789ab",
    );
    // Built outside a checkout, or by something that wrote another value there.
    expect(builtFrom(undefined)).toEqual({});
    expect(builtFrom("HEAD")).toEqual({});
  });

  it("removes the saved token wherever it appears, and token-like keys", () => {
    const token = "tk_abc123secretvalue";
    const event = {
      message: `socket closed for ${token}`,
      extra: { hello: { type: "hello", token }, authorization: "Bearer xyz" },
      breadcrumbs: [{ message: `{"token":"${token}"}` }],
    };
    const out = scrubEvent(event, token);
    expect(JSON.stringify(out)).not.toContain(token);
    expect(out.extra.hello.token).toBe("[redacted]");
    expect(out.extra.authorization).toBe("[redacted]");
    expect(out.message).toBe("socket closed for [redacted]");
  });

  it("redacts token values in text even when no token is saved", () => {
    const out = scrubEvent({ message: 'bad hello {"token":"zzz999yyy"}' }, null);
    expect(out.message).not.toContain("zzz999yyy");
  });

  it("drops console and input breadcrumbs, which can hold chat text", () => {
    expect(filterBreadcrumb({ category: "console", message: "chat: hi" })).toBeNull();
    expect(filterBreadcrumb({ category: "ui.input", message: "input#chat-input" })).toBeNull();
    expect(filterBreadcrumb({ message: "no category" })).toBeNull();
  });

  it("keeps navigation and request breadcrumbs, without query strings or ids", () => {
    const crumb = filterBreadcrumb({
      category: "fetch",
      data: { url: "/v1/world?x=1", method: "GET" },
    });
    expect(crumb?.data).toEqual({ url: "/v1/world", method: "GET" });
    const nav = filterBreadcrumb({
      category: "navigation",
      data: { from: "/r/r_abc", to: "/p/p_def?x=1" },
    });
    expect(nav?.data).toEqual({ from: "/r/:id", to: "/p/:id" });
    const event = scrubEvent({ request: { url: "https://terrakin.org/r/r_abc" } }, null);
    expect(JSON.stringify(event)).not.toContain("r_abc");
  });

  it("reduces a click to tag, id, and classes, never its labels", () => {
    // What Sentry builds on its own for a click on an image in Juniper's post.
    const crumb = {
      category: "ui.click",
      message: 'button.media-open[aria-label="Open image by Juniper"]',
      data: { "ui.component_name": "Juniper" },
    };
    const target = {
      tagName: "BUTTON",
      id: "",
      className: "media-open  big",
      getAttribute: () => "Open image by Juniper",
    };
    const out = filterBreadcrumb(crumb, { event: { target } });
    expect(out?.message).toBe("button.media-open.big");
    expect(JSON.stringify(out)).not.toContain("Juniper");

    const withId = filterBreadcrumb(
      { category: "ui.click", message: 'button#claim[title="Ada"]' },
      { event: { target: { tagName: "BUTTON", id: "claim", className: "" } } },
    );
    expect(withId?.message).toBe("button#claim");
  });

  it("keeps our api and live crumbs as a templated message with no data", () => {
    const crumb = filterBreadcrumb({
      category: "api",
      message: "POST /v1/posts/p_0123456789abcdef/like?q=secret 429 rate_limited",
      data: { text: "hi" },
    });
    expect(crumb).toEqual({
      category: "api",
      message: "POST /v1/posts/:id/like 429 rate_limited",
    });
  });

  it("templates ids, handles, codes, and a world link's place wherever they appear", () => {
    for (const [raw, templated] of [
      ["/r/r_abc123", "/r/:id"],
      ["https://terrakin.org/p/p_0123456789abcdef", "https://terrakin.org/p/:id"],
      ["/v1/residents/r_abc/posts?before=x", "/v1/residents/:id/posts?before=x"],
      ["/v1/residents/r_abc/following", "/v1/residents/:id/following"],
      ["/media/m_0123456789abcdef", "/media/:id"],
      ["https://terrakin.org/u/wren_bot", "https://terrakin.org/u/:handle"],
      ["/v1/residents/by-handle/wren", "/v1/residents/by-handle/:handle"],
      ['{"upTo":"n_0123456789abcdef"}', '{"upTo":":id"}'],
      ["/claim/abcd-efgh-jkmn-pqrs", "/claim/:id"],
      ["/i/x7y8z9", "/i/:id"],
      ["/world?at=t_ivy&view=3d", "/world?at=:at&view=3d"],
      ["/world?view=3d&at=12,4", "/world?view=3d&at=:at"],
      [
        "DELETE /v1/owner/link/r_0123456789abcdef 500 internal",
        "DELETE /v1/owner/link/:id 500 internal",
      ],
      // A passkey's claim id (RFC 0037) is the one id with two letters before the underscore.
      [
        "DELETE /v1/claims/pk_0123456789abcdef 404 not_found",
        "DELETE /v1/claims/:id 404 not_found",
      ],
    ] as const) {
      expect(templateIds(raw), raw).toBe(templated);
    }
  });

  it("names spans by template and drops query strings from them", () => {
    const span = {
      name: "GET /v1/residents/r_0123456789abcdef?with=r_fedcba9876543210",
      attributes: {
        "url.full": "https://terrakin.org/r/r_0123456789abcdef?ref=x",
        "url.query": "ref=x",
        "http.request.header.authorization": "Bearer abc",
      },
    };
    const out = scrubSpan(span, null);
    expect(out.name).toBe("GET /v1/residents/:id");
    expect(out.attributes).toEqual({
      "url.full": "https://terrakin.org/r/:id",
      "http.request.header.authorization": "[redacted]",
    });
  });

  it("never lets an element's labels or a resident id into a span", () => {
    const span = {
      name: 'click div.home > img[alt="Wren Ashby\'s home"]',
      attributes: {
        "browser.web_vital.lcp.element": 'div.home > img[alt="Wren Ashby\'s home"]',
        "browser.web_vital.inp.target": 'article[aria-label="Post by Wren"]',
        "browser.web_vital.cls.source.1": 'button[title="Remove photo.png"]',
        "sentry.op": "ui.interaction.click",
        "url.full": "https://terrakin.org/v1/owner/link/r_0123456789abcdef",
      },
    };
    const out = scrubSpan(span, null);
    const json = JSON.stringify(out);
    for (const secret of ["Wren", "photo.png", "r_0123456789abcdef"]) {
      expect(json).not.toContain(secret);
    }
    expect(out.name).toBe("click div.home > img");
    expect(out.attributes).toEqual({
      "sentry.op": "ui.interaction.click",
      "url.full": "https://terrakin.org/v1/owner/link/:id",
    });
  });

  it("drops a click it can't describe, rather than keep Sentry's message", () => {
    const crumb = { category: "ui.click", message: 'a[title="photo of Wren.png"]' };
    expect(filterBreadcrumb(crumb)).toBeNull();
    expect(filterBreadcrumb(crumb, { event: { target: null } })).toBeNull();
  });
});

describe("error reports are ours to fix", () => {
  const frames = (...filenames: string[]) => ({
    exception: {
      values: [{ stacktrace: { frames: filenames.map((filename) => ({ filename })) } }],
    },
  });

  it("drops an error whose every frame is a browser extension's", () => {
    expect(fromBrowserExtension(frames("chrome-extension://abc/inpage.js"))).toBe(true);
    expect(
      fromBrowserExtension(frames("moz-extension://x/content.js", "webkit-masked-url://hidden/")),
    ).toBe(true);
  });

  it("drops a wallet's rejected plain object, known only by its serialized stack", () => {
    const event = {
      exception: { values: [{}] },
      extra: {
        __serialized__: {
          code: 4900,
          message: "The provider is disconnected from all chains.",
          stack:
            "Error: The provider is disconnected from all chains.\n    at o (chrome-extension://acm/background.js:4:8452536)\n    at chrome-extension://acm/background.js:4:10318288",
        },
      },
    };
    expect(fromBrowserExtension(event)).toBe(true);
  });

  it("keeps an error that passed through our own code, or that names no script", () => {
    expect(
      fromBrowserExtension(
        frames("chrome-extension://abc/inpage.js", "https://terrakin.org/assets/index.js"),
      ),
    ).toBe(false);
    expect(fromBrowserExtension(frames("https://terrakin.org/assets/world.js"))).toBe(false);
    expect(fromBrowserExtension({ exception: { values: [{}] } })).toBe(false);
  });
});

describe("analytics hits carry templates, never real pages", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  const fakeWindow = (pathname: string, hostname = "terrakin.org") => ({
    location: { origin: `https://${hostname}`, hostname, pathname },
    dataLayer: undefined as unknown[] | undefined,
    gtag: undefined as ((...args: unknown[]) => void) | undefined,
  });

  it("sets the template, a fixed title, and no referrer before the page view", () => {
    const calls: unknown[][] = [];
    const win = { ...fakeWindow("/r/r_secret"), gtag: (...args: unknown[]) => calls.push(args) };
    vi.stubGlobal("window", win);
    pageView("/r/:id");
    const fields = {
      page_location: "https://terrakin.org/r/:id",
      page_title: "Profile",
      page_referrer: "",
    };
    expect(calls).toEqual([
      ["set", fields],
      ["event", "page_view", fields],
    ]);
  });

  it("sets the page fields on load, before config and before any event", () => {
    vi.stubEnv("PROD", true);
    const appended: { src?: string }[] = [];
    const win = fakeWindow("/p/p_secret");
    vi.stubGlobal("window", win);
    vi.stubGlobal("document", {
      createElement: () => ({}),
      head: { append: (s: { src?: string }) => appended.push(s) },
    });
    startAnalytics("/p/:id");
    const layer = (win.dataLayer ?? []).map((a) => Array.from(a as ArrayLike<unknown>));
    expect(layer.map((a) => a[0])).toEqual(["js", "set", "config"]);
    expect(layer[1]?.[1]).toEqual({
      page_location: "https://terrakin.org/p/:id",
      page_title: "Post",
      page_referrer: "",
    });
    expect(JSON.stringify(layer)).not.toContain("p_secret");
    expect(appended[0]?.src).toContain("googletagmanager.com/gtag/js");
  });

  it("never loads anywhere but the production site", () => {
    vi.stubEnv("PROD", true);
    for (const host of [
      "localhost",
      "192.168.4.20",
      "100.101.102.103",
      "terrakin.test",
      "preview.terrakin.org",
    ]) {
      const win = fakeWindow("/", host);
      vi.stubGlobal("window", win);
      startAnalytics("/");
      expect(win.dataLayer, host).toBeUndefined();
      expect(win.gtag, host).toBeUndefined();
    }
  });

  it("treats only a production build on terrakin.org as production", () => {
    expect(isProductionSite("terrakin.org", true)).toBe(true);
    expect(isProductionSite("terrakin.org", false)).toBe(false);
    expect(isProductionSite("www.terrakin.org", true)).toBe(false);
    expect(isProductionSite("localhost", true)).toBe(false);
    expect(isProductionSite("192.168.1.10", true)).toBe(false);
  });
});

describe("landing live line", () => {
  it("counts residents and who is online", () => {
    expect(populationLine(12, 3)).toBe("12 residents, 3 online now");
    expect(populationLine(1, 1)).toBe("1 resident, 1 online now");
    expect(populationLine(5, 0)).toBe("5 residents, quiet right now");
    expect(populationLine(0, 0)).toBe("Nobody here yet. Be the first");
  });
});
