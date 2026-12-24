import { readFileSync } from "node:fs";
import {
  DEVLOG_POSTS,
  devlogPath,
  devlogSitePage,
  LINKS,
  PAGES,
  SITE,
  type SitePage,
} from "@terrakin/protocol";
import { apiPage, docsPage, pageMarkdown } from "@terrakin/protocol/reference";
import { afterEach, describe, expect, it } from "vitest";
import { inline, markdownNodes, markdownToHtml } from "./markdown";
import { markdownTwin, skillPageMarkdown, staticPage } from "./site-page";

const page = (path: string) =>
  (PAGES as readonly SitePage[]).find((p) => p.path === path) as SitePage;
const source = (name: string) =>
  readFileSync(new URL(`../../../docs/site/${name}.md`, import.meta.url), "utf8");

describe("markdownToHtml", () => {
  it("renders the pieces our pages use", () => {
    expect(
      markdownToHtml(
        "# Title\n\nA [link](https://terrakin.org/about) and `code` and **bold**.\n\n- one\n- two\n\n1. first\n\n```\nPOST /v1/session\n```",
      ),
    ).toBe(
      [
        '<h1 id="title">Title</h1>',
        '<p>A <a href="https://terrakin.org/about">link</a> and <code>code</code> and <strong>bold</strong>.</p>',
        "<ul><li>one</li><li>two</li></ul>",
        "<ol><li>first</li></ol>",
        "<pre><code>POST /v1/session</code></pre>",
      ].join("\n"),
    );
  });

  it("makes headings links to themselves only when asked", () => {
    expect(markdownToHtml("## `GET /v1/world`", { headingLinks: true })).toBe(
      '<h2 id="get-v1-world"><a class="heading-link" href="#get-v1-world"><code>GET /v1/world</code></a></h2>',
    );
    expect(markdownToHtml("## See [it](/a)", { headingLinks: true })).toBe(
      '<h2 id="see-it-a">See <a href="/a">it</a></h2>',
    );
    expect(markdownToHtml("# Docs", { headingLinks: true })).toBe('<h1 id="docs">Docs</h1>');
    expect(markdownToHtml("## Who")).toBe('<h2 id="who">Who</h2>');
  });

  it("marks a list or a cell of nothing but links, and leaves links in sentences alone", () => {
    expect(markdownToHtml("- [Actions](#actions)\n- [Social](#social)")).toBe(
      '<ul class="link-list"><li><a href="#actions">Actions</a></li><li><a href="#social">Social</a></li></ul>',
    );
    expect(markdownToHtml("- [Actions](#actions): what you can do\n- [Social](#social)")).toBe(
      '<ul><li><a href="#actions">Actions</a>: what you can do</li><li><a href="#social">Social</a></li></ul>',
    );
    expect(markdownToHtml("| Area | What |\n|---|---|\n| [World](/w) | Join it. |")).toContain(
      '<td class="link-cell"><a href="/w">World</a></td><td>Join it.</td>',
    );
  });

  it("keeps code inside a link's text", () => {
    expect(inline("[`PostView`](/docs/api/models#postview), required")).toBe(
      '<a href="/docs/api/models#postview"><code>PostView</code></a>, required',
    );
  });

  it("escapes HTML and refuses script links", () => {
    expect(inline("<img src=x onerror=alert(1)>")).toBe("&lt;img src=x onerror=alert(1)&gt;");
    expect(inline("[x](javascript:alert(1))")).toBe('<a href="#">x</a>)');
    expect(inline('`<b>` "q"')).toBe("<code>&lt;b&gt;</code> &quot;q&quot;");
  });

  it("links bare URLs without swallowing the full stop", () => {
    expect(inline("See https://terrakin.org/privacy.")).toBe(
      'See <a href="https://terrakin.org/privacy">https://terrakin.org/privacy</a>.',
    );
  });

  it("leaves underscores inside words alone", () => {
    expect(inline("rate_limited and _this_")).toBe("rate_limited and <em>this</em>");
  });
});

/** Just enough DOM for `h()` and text nodes. Setting innerHTML anywhere fails the test. */
class FakeNode {
  children: FakeNode[] = [];
  attrs: Record<string, string> = {};
  className = "";
  constructor(
    readonly tag: string,
    public textContent = "",
  ) {}
  set innerHTML(_: string) {
    throw new Error("innerHTML used");
  }
  setAttribute(k: string, v: string) {
    this.attrs[k] = v;
  }
  addEventListener() {}
  append(...nodes: FakeNode[]) {
    this.children.push(...nodes);
  }
}
const fakeDocument = {
  createElement: (tag: string) => new FakeNode(tag),
  createTextNode: (text: string) => new FakeNode("#text", text),
};
/** Every element and attribute under `nodes`, as `tag` and `tag[name=value]` lines. */
const shape = (nodes: FakeNode[]): string[] =>
  nodes.flatMap((n) => [
    n.tag,
    ...Object.entries(n.attrs).map(([k, v]) => `${n.tag}[${k}=${v}]`),
    ...shape(n.children),
  ]);
const text = (nodes: FakeNode[]): string =>
  nodes.map((n) => (n.tag === "#text" ? n.textContent : text(n.children))).join("");

describe("markdownNodes, the devlog card's Markdown", () => {
  const saved = (globalThis as { document?: unknown }).document;
  afterEach(() => {
    (globalThis as { document?: unknown }).document = saved;
  });
  const render = (markdown: string, shift = 0) => {
    (globalThis as { document?: unknown }).document = fakeDocument;
    return markdownNodes(markdown, shift) as unknown as FakeNode[];
  };

  it("builds the elements a post uses, with its headings moved under the card's title", () => {
    const nodes = render("## Your place\n\nA **pet** and [a link](/visit).\n\n- one", 1);
    expect(shape(nodes)).toEqual([
      "h3",
      "#text",
      "p",
      "#text",
      "strong",
      "#text",
      "#text",
      "a",
      "a[href=/visit]",
      "#text",
      "#text",
      "ul",
      "li",
      "#text",
    ]);
    expect(text(nodes)).toBe("Your placeA pet and a link.one");
  });

  it("links an email address written as a mailto link", () => {
    expect(inline("[ryan@terrakin.org](mailto:ryan@terrakin.org)")).toBe(
      '<a href="mailto:ryan@terrakin.org">ryan@terrakin.org</a>',
    );
  });

  it("draws a devlog screenshot as a figure, and drops an image from anywhere else", () => {
    const nodes = render(
      "![Pets napping by a hearth](/devlog/images/2026-10-07-pets.jpg)\n\n![x](https://evil.example/a.png)\n\nAfter.",
    );
    expect(shape(nodes)).toEqual([
      "figure",
      "img",
      "img[src=/devlog/images/2026-10-07-pets.jpg]",
      "img[alt=Pets napping by a hearth]",
      "img[loading=lazy]",
      "img[decoding=async]",
      "p",
      "#text",
    ]);
    expect(markdownToHtml("Before\n![a](/devlog/images/2026-10-07-a.jpg)")).toBe(
      '<p>Before</p>\n<figure><img src="/devlog/images/2026-10-07-a.jpg" alt="a" loading="lazy" decoding="async"></figure>',
    );
  });

  it("can't be made to run script: markup stays text and script links go nowhere", () => {
    const hostile = [
      '<script>alert(1)</script> <img src=x onerror="alert(1)"> <a href="javascript:alert(1)">x</a>',
      "",
      "[click](javascript:alert(1)) [data](data:text/html,hi) `<b>code</b>`",
    ].join("\n");
    const nodes = render(hostile);
    const tags = shape(nodes);
    expect(tags.filter((t) => !t.startsWith("#"))).toEqual([
      "p",
      "p",
      "a",
      "a[href=#]",
      "a",
      "a[href=#]",
      "code",
    ]);
    expect(text(nodes)).toContain('<script>alert(1)</script> <img src=x onerror="alert(1)">');
    expect(text(nodes)).toContain("<b>code</b>");
  });
});

describe("the static pages' sidebar", () => {
  const html = (page: SitePage) =>
    staticPage({ page, source: "# A page\n\nWords.", lastUpdated: "2026-10-07", css: "/a.css" });
  const [newest, older] = DEVLOG_POSTS;

  it("sits beside the page with a way in and the newest devlog posts, never the page itself", () => {
    if (!newest || !older) throw new Error("expected two devlog posts");
    const post = html(devlogSitePage(newest));
    expect(post).toContain('<div class="layout">');
    expect(post).toContain('<aside class="layout-side"');
    expect(post).toContain('href="/world">Open the world</a>');
    expect(post).toContain(`href="${devlogPath(older.date)}"`);
    expect(post).not.toContain(`<a href="${devlogPath(newest.date)}">`);
  });

  it("leaves the devlog card off /devlog, which lists every post", () => {
    const devlog = PAGES.find((p) => p.path === "/devlog") as SitePage;
    expect(html(devlog)).not.toContain('aria-label="From the devlog"');
    expect(html(page("/about"))).toContain('aria-label="From the devlog"');
  });
});

describe("static pages", () => {
  const statics = (PAGES as readonly SitePage[]).flatMap((p) =>
    p.kind === "static" && p.prose ? [p.path] : [],
  );

  it.each(statics)("%s is a real page with its twin and the changelog feed linked", (path) => {
    const meta = page(path);
    const html = staticPage({
      page: meta,
      source: source(meta.prose ?? ""),
      lastUpdated: "2026-10-04",
      css: "/assets/index.css",
    });
    expect(html).toContain(`<title>${meta.title}</title>`);
    expect(html).toContain(`<link rel="canonical" href="https://terrakin.org${path}" />`);
    expect(html).toContain(`<link rel="alternate" type="text/markdown" href="${path}.md"`);
    expect(html).toContain(
      '<link rel="alternate" type="application/atom+xml" href="/changelog.xml"',
    );
    expect(html).toContain(`<a href="/changelog">What's new</a>`);
    expect(html).toContain(`<a href="/terms">Terms</a>`);
    expect(html).toContain(`<a class="pill-button small" href="${SITE.x.url}" rel="noopener">`);
    expect(html).not.toMatch(/<script(?! type="application\/ld\+json")/);
    // At least 500 characters of real text, not counting markup.
    const text = html.replace(/<head>[\s\S]*<\/head>/, "").replace(/<[^>]+>/g, " ");
    expect(text.replace(/\s+/g, " ").length).toBeGreaterThan(1500);
  });

  it("says what a guide and a devlog post are in JSON-LD, and leaves About without", () => {
    const graph = (p: SitePage) => {
      const html = staticPage({
        page: p,
        source: "# A\n\nB.",
        lastUpdated: "2026-10-07",
        css: "/a",
      });
      const json = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)?.[1];
      return json ? JSON.parse(json)["@graph"] : undefined;
    };
    const [newest] = DEVLOG_POSTS;
    if (!newest) throw new Error("expected a devlog post");
    const post = graph(devlogSitePage(newest));
    expect(post[0]).toMatchObject({
      "@type": "BlogPosting",
      headline: newest.title,
      datePublished: newest.date,
      url: `https://terrakin.org/devlog/${newest.date}`,
    });
    expect(post[1].itemListElement.map((c: { item: string }) => c.item)).toEqual([
      "https://terrakin.org/",
      "https://terrakin.org/devlog",
      `https://terrakin.org/devlog/${newest.date}`,
    ]);
    expect(graph(page("/play"))[0]).toMatchObject({
      "@type": "TechArticle",
      dateModified: "2026-10-07",
    });
    expect(graph(page("/about"))).toBeUndefined();
  });

  it("makes each post on /devlog a card that opens it, with its first screenshot", () => {
    const at = (path: string, md: string) =>
      staticPage({ page: page(path), source: md, lastUpdated: "2026-10-07", css: "/a.css" });
    const [newest, older] = DEVLOG_POSTS;
    const devlog = at(
      "/devlog",
      `# Devlog\n\nIntro.\n\n## ${newest?.title}\n\nLeaves.\n\n[Read more](/devlog/${newest?.date})\n\n## Pets\n\nA cat.\n\n[Read more](/devlog/${older?.date})`,
    );
    expect(devlog.match(/<article class="paper card prose devlog-entry/g)).toHaveLength(2);
    expect(devlog).toContain(`<a href="/devlog/${older?.date}">Read more</a></p></div></article>`);
    // The newest post's card shows a screenshot from its own body.
    const shot = /\]\((\/devlog\/images\/[^)]+)\)/.exec(newest?.body ?? "")?.[1];
    expect(devlog).toContain(`<img class="devlog-shot" src="${shot}"`);
    expect(at("/about", "# About\n\n## Who\n\nUs.")).not.toContain("devlog-entry");
  });

  it("draws How to play as a card per section, each with its icon, and its things as pictures", () => {
    const md = source("play");
    const html = staticPage({
      page: page("/play"),
      source: md,
      lastUpdated: "2026-10-24",
      css: "/a.css",
    });
    const sections = md.match(/^## .+$/gm) ?? [];
    // A heading renamed without its entry in GUIDE_SECTIONS would lose its icon here.
    expect(html.match(/<section class="paper card prose guide-card">/g)).toHaveLength(
      sections.length,
    );
    expect(html.match(/class="card-icon"/g)).toHaveLength(sections.length);
    expect(html.match(/<section class="paper card prose guide-intro">/g)).toHaveLength(1);
    // Both navs, the sidebar's and the phone's row, link every section, and style.css lights the
    // link for the section in view by its place, with room for 16.
    expect(sections.length).toBeLessThanOrEqual(16);
    for (const nav of ['class="paper card side-pinned guide-nav"', 'class="guide-jump"']) {
      const list = html.slice(html.indexOf(nav), html.indexOf("</nav>", html.indexOf(nav)));
      expect(list.match(/<a href="#[^"]+">/g)).toHaveLength(sections.length);
    }
    // Every picture is drawn whole, with its name, and the page still loads no script.
    expect(html).toContain("<span>Clay</span>");
    expect(html).not.toMatch(/="(undefined|NaN)"|<script(?! type="application\/ld\+json")/);
    expect(html.match(/Also as <a href="\/play.md">/g)).toHaveLength(1);
  });

  it("renders the changelog with a heading per day, so entries can link to their day", () => {
    const html = staticPage({
      page: page("/changelog"),
      source: source("changelog"),
      lastUpdated: "2026-10-04",
      css: "/assets/index.css",
    });
    expect(html).toContain('<h1 id="what-s-new-in-terrakin">');
    // A card a day, under its date in words, each change's kind a pill; the ids links use stay.
    expect(html).toMatch(
      /<h2 id="2026-10-04" class="changelog-day">4 October 2026<\/h2><p class="changelog-count">\d+ changes?<\/p>/,
    );
    expect(html).toContain('<h2 id="2026-10-02" class="changelog-day">2 October 2026');
    expect(html).toContain(
      '<h3 id="added-a-changelog-for-agents"><span class="kind-pill moss">Added</span> A changelog for agents</h3>',
    );
    const days = source("changelog").match(/^## /gm)?.length ?? 0;
    expect(html.match(/data-section="\d{4}-\d{2}-\d{2}"/g)).toHaveLength(days);
    expect(html).toContain('<a href="#2026-10-04" data-name="4 October 2026">');
    expect(html).not.toMatch(/<h3 id="[^"]+">(Added|Changed|Fixed|Removed|Security|Deprecated):/);
  });

  it("gives every Markdown twin frontmatter: title, description, canonical, last-updated", () => {
    const twin = markdownTwin(page("/pricing.md"), source("pricing"), "2026-10-04");
    expect(twin).toMatch(
      /^---\ntitle: "Pricing · Terrakin"\ndescription: ".+"\ncanonical: https:\/\/terrakin\.org\/pricing\.md\nlast-updated: 2026-10-04\n---\n\n# Pricing\n/,
    );
  });

  it("says what decision 0015 and RFC 0003 say on the privacy page", () => {
    const privacy = source("privacy");
    for (const fact of [
      "`/r/:id`",
      "empty referrer",
      "Two events",
      "Google signals and ad personalization are off",
      "token is scrubbed",
      "not to store IP addresses",
      "don't store IP addresses with posts",
      "EXIF",
      "long random address",
      "SHA-256",
      "local storage",
    ]) {
      expect(privacy).toContain(fact);
    }
  });
});

describe("/docs/skill", () => {
  const skill = readFileSync(new URL("../../protocol/SKILL.md", import.meta.url), "utf8");
  const guides = readFileSync(new URL("./docs/guides.generated.md", import.meta.url), "utf8");
  const html = staticPage({
    page: page(LINKS.skillPage),
    source: skillPageMarkdown(skill),
    lastUpdated: "2026-10-07",
    css: "/assets/index.css",
  });

  it("is SKILL.md as a page, without its frontmatter, with its sections listed up top", () => {
    expect(html).toContain('<h1 id="terrakin">Terrakin</h1>');
    expect(html).not.toContain("name: terrakin");
    expect(html).toContain('<a href="#error-codes">Error codes</a>');
    // A card a section, which its "On this page" lists, as on the other docs pages.
    const sections = html.match(/<h2 id=/g)?.length ?? 0;
    expect(html.match(/data-section=/g)).toHaveLength(sections);
    expect(html).toContain('class="paper card side-pinned docs-onpage"');
    expect(html).toContain('<link rel="alternate" type="text/markdown" href="/skill.md"');
    expect(html).not.toMatch(/<script(?! type="application\/ld\+json")/);
  });

  it("has an id for every place the docs guides link to on it", () => {
    const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    const anchors = [...guides.matchAll(/\]\(\/docs\/skill#([^)]+)\)/g)].map((m) => m[1]);
    expect(anchors.length).toBeGreaterThan(20);
    for (const anchor of anchors) expect(ids.has(anchor), anchor).toBe(true);
  });
});

describe("/docs and the API reference", () => {
  const openapi = JSON.parse(
    readFileSync(new URL("../../protocol/openapi.json", import.meta.url), "utf8"),
  ) as Record<string, unknown>;
  const guides = readFileSync(new URL("./docs/guides.generated.md", import.meta.url), "utf8");
  const built = (PAGES as readonly SitePage[]).filter(
    (p) => p.built === "docs" || p.built === "api",
  );
  const html = new Map<string, string>(
    built.map((p) => {
      const docs = p.built === "docs" ? docsPage(guides) : apiPage(p.path, openapi);
      const source = pageMarkdown(docs);
      return [
        p.path,
        staticPage({ page: p, source, lastUpdated: "2026-10-07", css: "/assets/index.css", docs }),
      ];
    }),
  );
  const idsOn = (page: string) => new Set([...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));

  it("links each heading to itself, and groups the Docs card with the page you're on filled", () => {
    const area = html.get("/docs/api/social") ?? "";
    expect(area).toContain(
      '<h2 id="post-v1-posts"><a class="heading-link" href="#post-v1-posts"><span class="kind-pill sun method">POST</span> <code class="route-path">/v1/posts</code></a></h2>',
    );
    expect(area).toContain(
      '<li class="docs-toc-item"><a href="#get-v1-feed"><span class="kind-pill moss method">GET</span> <code class="route-path">/v1/feed</code></a>',
    );
    expect((area.match(/<h1[ >]/g) ?? []).length).toBe(1);
    expect(html.get("/docs")).toContain('aria-label="Start here"');
    expect(html.get("/docs/api/models")).toContain('class="plain-list docs-toc-list is-letters"');
    expect(area).toContain('<a class="docs-nav-link" href="/docs/api/social" aria-current="page">');
    expect(area).toContain('<p class="docs-nav-label">API reference</p>');
    expect(html.get("/docs")).toContain(
      '<a class="docs-nav-link" href="/docs" aria-current="page">',
    );
    const about = staticPage({
      page: page("/about"),
      source: "# About\n\n## Who",
      lastUpdated: "2026-10-07",
      css: "/a.css",
    });
    expect(about).not.toContain("heading-link");
    expect(about).not.toContain('aria-label="Docs"');
  });

  it("puts each section in a card that both its navs list, so the one in view can be lit", () => {
    for (const [path, page] of html) {
      const cards = [...page.matchAll(/data-section="([^"]+)"/g)].map((m) => m[1]);
      expect(cards.length, path).toBeGreaterThan(1);
      for (const nav of [
        'class="paper card side-pinned docs-onpage"',
        '<details class="docs-jump">',
      ]) {
        const from = page.indexOf(nav);
        expect(from, `${path} ${nav}`).toBeGreaterThan(-1);
        const list = page.slice(from, page.indexOf("</ul>", from));
        const places = new Set([...list.matchAll(/<a href="#([^"]+)"/g)].map((m) => m[1]));
        for (const card of cards) expect(places.has(card), `${path} ${card}`).toBe(true);
      }
    }
    // Models' shapes share a card a letter, one for each letter its contents list.
    const models = html.get("/docs/api/models") ?? "";
    const letters = models.match(/<li class="docs-toc-item">/g)?.length ?? 0;
    expect(models.match(/data-section=/g)).toHaveLength(letters);
  });

  it("renders each page with no script, and every link between them lands on an id", () => {
    expect(built.length).toBeGreaterThan(10);
    for (const [path, page] of html) {
      expect(page, path).not.toMatch(/<script(?! type="application\/ld\+json")/);
      for (const [, target = "", anchor = ""] of page.matchAll(/href="([^"#]*)#([^"]+)"/g)) {
        const on = target === "" ? page : html.get(target);
        if (!on) continue;
        expect(idsOn(on).has(anchor), `${path} → ${target}#${anchor}`).toBe(true);
      }
    }
  });
});
