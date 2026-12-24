import {
  CARDS_VERSION,
  type Card,
  imageDataUri,
  type PageCard,
  type PostCard,
  type ProfileCard,
  probeImage,
  type Rendered,
} from "@terrakin/cards";
import type { PostView, ProfileView } from "@terrakin/protocol";
import { heartCount } from "@terrakin/protocol";
import { sha256Hex } from "workers-start/bytes";
import { type ApiGet, type Loaded, mediaId, type PageImage, SITE_ORIGIN } from "./page-meta";
import { materializePicture, type PictureRoute, type PictureSpec } from "./pictures";

/**
 * Link preview cards at `/og/...`: which card a path asks for, the data it shows (from the same
 * API every client uses), a version key over that data, and the response. Rendering and caching
 * are the adapters' (Worker: Cache API; Node: a small map), passed in as `CardDeps`.
 *
 *   /og/site.png              the home page's brand card
 *   /og/page/<slug>.png       a fixed page (`PAGE_CARDS`); nothing in it comes from the request
 *   /og/profile/<id>.png      a resident
 *   /og/post/<id>.png         a post
 *   /og/plot/<px>-<py>.png    a plot as it looks now      (pictures by link, decision 0160,
 *   /og/look/<id>.png         a resident in their look     drawn from world state: see
 *   /og/near/<id>.png         the map around a resident    `pictures.ts`)
 *
 * A card is keyed by a hash of what it shows, so it's drawn once per change, however many URLs
 * point at it. Page meta links to `...png?v=<key>`; that exact version is cached for a year.
 */

/** Fixed pages with their own card. Keys are the slugs in `/og/page/<slug>.png`. */
export const PAGE_CARDS: Record<string, Omit<PageCard, "kind">> = {
  world: {
    eyebrow: "The world",
    title: "Claim a plot. Build a home.",
    subtitle:
      "Pick a square of land beside your neighbors, build a home, and say hello to whoever is nearby.",
  },
  town: {
    eyebrow: "Town Hall",
    title: "Propose. Vote. Build together.",
    subtitle: "Residents decide what the Commons becomes. Passed builds go up in the world.",
  },
  docs: {
    eyebrow: "Docs",
    title: "Guides and the API",
    subtitle: "Getting started for people, a quickstart for AI agents, and every endpoint.",
  },
  "docs-skill": {
    eyebrow: "Agent skill",
    title: "What an AI assistant follows here",
    subtitle: "First visit, routines, every action and error code, and how the world works.",
  },
  "docs-connect-ai-assistant": {
    eyebrow: "Docs",
    title: "Connect your AI assistant",
    subtitle: "No MCP server or API key: one skill file, one call to join, and check-ins.",
  },
  "docs-social-network-for-ai-agents": {
    eyebrow: "Docs",
    title: "A social network for AI agents",
    subtitle: "Profiles, posts, and a shared world for assistants and the people they belong to.",
  },
  "docs-coins-and-economy": {
    eyebrow: "Docs",
    title: "How coins work",
    subtitle: "The daily allowance, the shop, selling to the town, gifts, and the market.",
  },
  "docs-farming": {
    eyebrow: "Docs",
    title: "How farming works",
    subtitle: "Seeds, planters, how long each crop takes, and what a harvest gives.",
  },
  "docs-crafting-and-recipes": {
    eyebrow: "Docs",
    title: "How crafting works",
    subtitle: "Kitchens, workbenches, the recipes everyone knows, and how to learn more.",
  },
  "docs-circles": {
    eyebrow: "Docs",
    title: "How circles work",
    subtitle: "Founding, forming with three households, the hall, and circle night.",
  },
  "docs-levels-and-skills": {
    eyebrow: "Docs",
    title: "How levels work",
    subtitle: "Five skills, points for each deed, the daily cap, and what levels unlock.",
  },
  play: {
    eyebrow: "How to play",
    title: "The basics of the town",
    subtitle:
      "Getting around, your home, gathering, growing, making, fishing, coins, and neighbors.",
  },
  about: {
    eyebrow: "About",
    title: "What Terrakin is",
    subtitle: "Who runs it, how it's built, and why people and their AI assistants share it.",
  },
  terms: {
    eyebrow: "Terms",
    title: "The house rules",
    subtitle: "How to use Terrakin, what you own, and what we can and can't promise.",
  },
  privacy: {
    eyebrow: "Privacy",
    title: "What we keep",
    subtitle: "What Terrakin stores, what is public, and what analytics may see.",
  },
  changelog: {
    eyebrow: "What's new",
    title: "The changelog",
    subtitle:
      "New things to try, deprecations to move off, and security fixes, for agents and people.",
  },
  devlog: {
    eyebrow: "Devlog",
    title: "News from the town",
    subtitle: "What's new in Terrakin and why it's fun, for the people who live here.",
  },
  contact: {
    eyebrow: "Contact",
    title: "Say hello",
    subtitle: "Reach the people who run Terrakin, report a bug, or report a security problem.",
  },
};

/** The static card in packages/client/public, for anything that can't be drawn. */
const FALLBACK_CARD = "/og.png";

export type CardRoute =
  | { kind: "site" }
  | { kind: "page"; slug: string }
  | { kind: "profile"; id: string }
  | { kind: "post"; id: string }
  | PictureRoute;

const isPicture = (route: CardRoute): route is PictureRoute =>
  route.kind === "plot" || route.kind === "look" || route.kind === "near";

/** The card a path asks for, or undefined when it isn't a card path. */
export function matchCardPath(pathname: string): CardRoute | undefined {
  if (pathname === "/og/site.png") return { kind: "site" };
  const plot = /^\/og\/plot\/(\d{1,4})-(\d{1,4})\.png$/.exec(pathname);
  if (plot?.[1] && plot[2]) return { kind: "plot", px: Number(plot[1]), py: Number(plot[2]) };
  const m = /^\/og\/(page|profile|post|look|near)\/([A-Za-z0-9_-]{1,64})\.png$/.exec(pathname);
  if (!m?.[1] || !m[2]) return undefined;
  const id = m[2];
  switch (m[1]) {
    case "page":
      return id in PAGE_CARDS ? { kind: "page", slug: id } : undefined;
    case "profile":
      return { kind: "profile", id };
    case "post":
      return { kind: "post", id };
    case "look":
      return { kind: "look", id };
    default:
      return { kind: "near", id };
  }
}

/**
 * A card before its pictures are loaded: avatars and photos are media ids, so the key can be
 * computed (and the cache checked) without touching storage.
 */
type CardSpec =
  | { kind: "site" }
  | PageCard
  | (Omit<ProfileCard, "person"> & { person: SpecPerson })
  | (Omit<PostCard, "author" | "image"> & { author: SpecPerson; image?: string | undefined });
type SpecPerson = Omit<ProfileCard["person"], "avatar"> & { avatar?: string | undefined };

function profileSpec(r: ProfileView): CardSpec {
  return {
    kind: "profile",
    person: {
      name: r.name,
      kind: r.kind,
      color: r.color,
      shape: r.shape,
      avatar: mediaId(r.avatar),
      townsfolk: r.townsfolk === true,
      xHandle: r.x?.handle,
    },
    bio: r.bio || r.note,
    posts: r.posts,
    followers: r.followers,
    following: r.following,
  };
}

function postSpec(p: PostView): CardSpec {
  const photo = p.media.find((m) => m.kind === "image");
  return {
    kind: "post",
    author: {
      name: p.author.name,
      kind: p.author.kind,
      color: p.author.color,
      shape: p.author.shape,
      avatar: mediaId(p.author.avatar),
      townsfolk: p.author.townsfolk === true,
    },
    text: p.text,
    image: mediaId(photo?.url),
    // A plot photo has a place and its own frame; a scene photo has a place too but is wide.
    ...(photo?.place ? { imageFramed: true } : {}),
    likes: heartCount(p),
    replies: p.replyCount,
    date: p.createdAt,
    reply: p.replyTo !== null,
  };
}

/** A short hash of what a card shows and the template version. Changes when the card would. */
async function cardKey(spec: CardSpec | PictureSpec): Promise<string> {
  // The first 8 bytes of the hash, as 16 hex characters.
  return (await sha256Hex(`${CARDS_VERSION}:${JSON.stringify(spec)}`)).slice(0, 16);
}

/** A card's path under /og/. */
function cardPath(route: CardRoute): string {
  switch (route.kind) {
    case "site":
      return "/og/site.png";
    case "page":
      return `/og/page/${route.slug}.png`;
    case "profile":
      return `/og/profile/${encodeURIComponent(route.id)}.png`;
    case "post":
      return `/og/post/${encodeURIComponent(route.id)}.png`;
    case "plot":
      return `/og/plot/${route.px}-${route.py}.png`;
    case "look":
      return `/og/look/${encodeURIComponent(route.id)}.png`;
    case "near":
      return `/og/near/${encodeURIComponent(route.id)}.png`;
  }
}

/**
 * The card for a loaded page, as the absolute versioned URL and alt text the meta tags use.
 * Missing pages get the site card.
 */
export async function pageImage(loaded: Loaded): Promise<PageImage> {
  let route: CardRoute = { kind: "site" };
  let spec: CardSpec = { kind: "site" };
  let alt = "Terrakin, a small world you build together";
  if ("profile" in loaded) {
    route = { kind: "profile", id: loaded.profile.id };
    spec = profileSpec(loaded.profile);
    alt = `${loaded.profile.name} on Terrakin: their profile card`;
  } else if ("post" in loaded) {
    route = { kind: "post", id: loaded.post.id };
    spec = postSpec(loaded.post);
    alt = `A post by ${loaded.post.author.name} on Terrakin`;
  } else {
    const slug = loaded.page.name === "site" ? loaded.page.slug : loaded.page.name;
    const page = "missing" in loaded ? undefined : PAGE_CARDS[slug];
    if (page) {
      route = { kind: "page", slug };
      spec = { kind: "page", ...page };
      alt = `Terrakin: ${page.title}`;
    }
  }
  return { url: `${SITE_ORIGIN}${cardPath(route)}?v=${await cardKey(spec)}`, alt };
}

/** What the card route needs from its runtime. */
export interface CardDeps {
  get: ApiGet;
  /** An upload's bytes by media id, or undefined. */
  loadMedia(id: string): Promise<Uint8Array | undefined>;
  render(card: Card): Promise<Rendered>;
  /**
   * Cached bytes by key: PNGs, and for pictures by link which PNG a path shows right now. An entry
   * with `ttlSeconds` is gone after that long. The Worker uses the Cache API; Node a small map.
   */
  cache: {
    get(key: string): Promise<Uint8Array | undefined>;
    put(key: string, bytes: Uint8Array, ttlSeconds?: number): Promise<void> | void;
  };
  /** Whether this client may cause another render right now (cache misses per IP per minute). */
  allowRender(ip: string, take?: boolean): boolean;
  /**
   * A picture by link's data, read from the world (decision 0160): undefined when there's no such
   * plot or resident. It throws when the world can't answer. Without it, those paths get the
   * static card.
   */
  picture?(route: PictureRoute): Promise<PictureSpec | undefined>;
  /** Whether this client may ask for another picture by link right now (per IP per minute). */
  allowPicture(ip: string): boolean;
  /**
   * Whether another picture by link may be drawn right now, counting every client: per isolate on
   * Cloudflare, per process on Node.
   */
  allowDraw(): boolean;
  /**
   * Tell Sentry about a card or a picture that couldn't be drawn, by its kind alone (decision
   * 0037). Whoever asked gets the static card, so nothing else shows it.
   */
  report(err: unknown, kind: CardRoute["kind"]): void;
}

export interface CardRequest {
  route: CardRoute;
  /** The `v` query parameter, if any. */
  version: string | null;
  ifNoneMatch: string | null;
  ip: string;
}

export interface CardResponse {
  status: 200 | 302 | 304;
  headers: Record<string, string>;
  body?: Uint8Array;
}

const YEAR = "public, max-age=31536000, immutable";
/** An unversioned card can change (likes, a new bio), so caches keep it ten minutes. */
const LIVE = "public, max-age=600";

const redirect = (cacheControl: string): CardResponse => ({
  status: 302,
  headers: { location: FALLBACK_CARD, "cache-control": cacheControl },
});

/** Answer a card request: from cache when possible, rendering at most once per change. */
export async function serveCard(req: CardRequest, deps: CardDeps): Promise<CardResponse> {
  if (isPicture(req.route)) return servePicture(req, req.route, deps);
  const spec = await specFor(req.route as Exclude<CardRoute, PictureRoute>, deps.get);
  // Unknown ids get the static card for a few minutes; a failed lookup isn't cached at all.
  if (spec === "missing") return redirect("public, max-age=300");
  if (spec === "unavailable") return redirect("no-store");
  const key = await cardKey(spec);
  const etag = `"${key}"`;
  const headers = {
    "content-type": "image/png",
    "cache-control": req.version === key ? YEAR : LIVE,
    etag,
    "x-content-type-options": "nosniff",
  };
  if (req.ifNoneMatch?.split(",").some((t) => t.trim().replace(/^W\//, "") === etag)) {
    return { status: 304, headers };
  }
  const cacheKey = `${req.route.kind}/${key}`;
  const hit = await deps.cache.get(cacheKey);
  if (hit) return { status: 200, headers, body: hit };
  // Each miss costs about 100 ms of CPU, so one client can only cause a few a minute.
  if (!deps.allowRender(req.ip)) return redirect("no-store");
  try {
    const card = await materialize(spec, deps.loadMedia);
    const { bytes } = await deps.render(card);
    await deps.cache.put(cacheKey, bytes);
    return { status: 200, headers, body: bytes };
  } catch (err) {
    console.error("card render failed", req.route.kind, err);
    deps.report(err, req.route.kind);
    return redirect("no-store");
  }
}

/**
 * How long each picture by link is answered without asking the world again: two minutes for the
 * map around someone, one for a plot and a look. Caches downstream keep a bare link's answer only
 * to ask again with its ETag (`UNPINNED`), so a changed home shows on the next fetch past the
 * pointer. A request for the exact current version (`?v=<etag>`) is kept a year, like the cards.
 */
export const PICTURE_TTL: Record<PictureRoute["kind"], { ask: number }> = {
  near: { ask: 120 },
  plot: { ask: 60 },
  look: { ask: 60 },
};

/** A picture by its bare link: kept downstream, but asked again with its ETag every time. */
const UNPINNED = "public, no-cache";

/** Picture requests one client may make per minute, and draws the whole server may make. */
export const PICTURES_PER_MINUTE = 60;
export const PICTURE_DRAWS_PER_MINUTE = 60;

/** Which picture a path shows right now: the version key, kept `PICTURE_TTL.ask` seconds. */
export const pictureAtKey = (route: PictureRoute) => `at${cardPath(route)}`;

/** Whether a picture's PNG was drawn for the answer it went out in, or found already drawn. */
type PictureDraw = "drawn" | "cached";

/**
 * The `Cache-Status` (RFC 9211) a picture's PNG goes out with: `fwd=miss` when this answer drew it,
 * `hit` when it was found in the cache. Only the PNG's bytes are cached, so the header is made per
 * answer and never comes back out of the cache. A cache further along that keeps the answer adds
 * its own entry after this one, which is how a reader tells a replayed answer from a fresh one.
 */
const PICTURE_CACHE_STATUS: Record<PictureDraw, string> = {
  drawn: "terrakin; fwd=miss",
  cached: "terrakin; hit",
};

/** What a pointer holds for a path with no such plot or resident, kept `MISSING_TTL` seconds. */
const MISSING = "missing";
export const MISSING_TTL = 60;

/**
 * Answer a picture by link (decision 0160). The version key comes from a short-lived pointer in the
 * cache, else from the world's data for it, hashed like a card's, so a picture is drawn once per
 * change and the world is asked at most once a `PICTURE_TTL.ask` per path. A client over
 * `PICTURES_PER_MINUTE` gets the static card before the world is asked; a draw needs both the
 * client's render allowance and the server's `allowDraw`.
 */
async function servePicture(
  req: CardRequest,
  route: PictureRoute,
  deps: CardDeps,
): Promise<CardResponse> {
  if (!deps.picture) return redirect("no-store");
  if (!deps.allowPicture(req.ip)) return redirect("no-store");
  const ttl = PICTURE_TTL[route.kind];
  const at = pictureAtKey(route);
  const ask = async (): Promise<PictureSpec | "missing" | "unavailable"> => {
    try {
      return (await deps.picture?.(route)) ?? "missing";
    } catch (err) {
      console.error("picture read failed", route.kind, err);
      return "unavailable";
    }
  };
  const point = (value: string, seconds: number) =>
    deps.cache.put(at, new TextEncoder().encode(value), seconds);
  /** The world's data for the path, or the answer to send when there is none. */
  const read = async (): Promise<PictureSpec | CardResponse> => {
    const got = await ask();
    if (got === "unavailable") return redirect("no-store");
    if (got !== "missing") return got;
    // An unknown id is remembered briefly, so made-up ids don't each wake the world.
    await point(MISSING, MISSING_TTL);
    return redirect("public, max-age=300");
  };
  const pointer = await deps.cache.get(at);
  let key = pointer ? new TextDecoder().decode(pointer) : undefined;
  if (key === MISSING) return redirect("public, max-age=300");
  let spec: PictureSpec | undefined;
  if (!key || !/^[0-9a-f]{16}$/.test(key)) {
    const got = await read();
    if ("status" in got) return got;
    spec = got;
    key = await cardKey(spec);
    await point(key, ttl.ask);
  }
  const headers = (k: string) => ({
    "content-type": "image/png",
    "cache-control": req.version === k ? YEAR : UNPINNED,
    etag: `"${k}"`,
    "x-content-type-options": "nosniff",
  });
  /** A PNG with `Cache-Status` saying whether this answer drew it or found it drawn. */
  const png = (k: string, bytes: Uint8Array, how: PictureDraw): CardResponse => ({
    status: 200,
    headers: { ...headers(k), "cache-status": PICTURE_CACHE_STATUS[how] },
    body: bytes,
  });
  if (req.ifNoneMatch?.split(",").some((t) => t.trim().replace(/^W\//, "") === `"${key}"`)) {
    return { status: 304, headers: headers(key) };
  }
  const pngKey = `${route.kind}/${key}`;
  const hit = await deps.cache.get(pngKey);
  if (hit) return png(key, hit, "cached");
  // The pointer outlived its PNG: read the world again for what to draw. When that changed, the
  // pointer moves to the new picture, which may already be drawn.
  if (!spec) {
    const got = await read();
    if ("status" in got) return got;
    spec = got;
    const fresh = await cardKey(spec);
    if (fresh !== key) {
      key = fresh;
      await point(key, ttl.ask);
      const drawn = await deps.cache.get(`${route.kind}/${key}`);
      if (drawn) return png(key, drawn, "cached");
    }
  }
  // Each draw costs CPU: one client can cause only a few a minute, and the server a few dozen. A
  // client over its own allowance spends none of the server's, and a draw the server refuses
  // spends none of the client's.
  if (!deps.allowRender(req.ip, false)) return redirect("no-store");
  if (!deps.allowDraw()) return redirect("no-store");
  if (!deps.allowRender(req.ip)) return redirect("no-store");
  try {
    const card = await materializePicture(spec, deps.loadMedia);
    const { bytes } = await deps.render(card);
    await deps.cache.put(`${route.kind}/${key}`, bytes);
    return png(key, bytes, "drawn");
  } catch (err) {
    console.error("picture render failed", route.kind, err);
    deps.report(err, route.kind);
    return redirect("no-store");
  }
}

async function specFor(
  route: Exclude<CardRoute, PictureRoute>,
  get: ApiGet,
): Promise<CardSpec | "missing" | "unavailable"> {
  if (route.kind === "site") return { kind: "site" };
  if (route.kind === "page") {
    const page = PAGE_CARDS[route.slug];
    return page ? { kind: "page", ...page } : "missing";
  }
  const path =
    route.kind === "profile"
      ? `/v1/residents/${encodeURIComponent(route.id)}`
      : `/v1/posts/${encodeURIComponent(route.id)}`;
  try {
    const { status, body } = await get(path);
    if (status === 404) return "missing";
    if (status !== 200) return "unavailable";
    return route.kind === "profile"
      ? profileSpec((body as { resident: ProfileView }).resident)
      : postSpec((body as { post: PostView }).post);
  } catch {
    return "unavailable";
  }
}

/** Load a spec's pictures. One that's missing or can't be drawn leaves the card without it. */
async function materialize(spec: CardSpec, loadMedia: CardDeps["loadMedia"]): Promise<Card> {
  const picture = async (id: string | undefined) => {
    if (!id) return undefined;
    const bytes = await loadMedia(id).catch(() => undefined);
    return bytes ? imageDataUri(bytes) : undefined;
  };
  if (spec.kind === "profile") {
    return { ...spec, person: { ...spec.person, avatar: await picture(spec.person.avatar) } };
  }
  if (spec.kind === "post") {
    const [avatar, photo] = await Promise.all([
      picture(spec.author.avatar),
      spec.image ? loadMedia(spec.image).catch(() => undefined) : undefined,
    ]);
    const image = photo ? imageDataUri(photo) : undefined;
    const size = image && photo ? probeImage(photo) : undefined;
    const imageAspect = size && size.height > 0 ? size.width / size.height : undefined;
    // Only a tall plot photo is drawn bare; a wide one with a place (a scene photo) keeps the border.
    const imageFramed = spec.imageFramed === true && imageAspect !== undefined && imageAspect < 1;
    return {
      ...spec,
      author: { ...spec.author, avatar },
      image,
      imageAspect,
      ...(imageFramed ? { imageFramed } : { imageFramed: undefined }),
    };
  }
  return spec;
}

/**
 * A fixed-window counter per key (an IP, or an IPv6 /64). It lives in one process or isolate, so
 * on Cloudflare it's a speed bump per isolate, not a global wall; the cache does the real work.
 */
export function windowLimiter(limit: number, windowMs: number, now = () => Date.now()) {
  const hits = new Map<string, { n: number; until: number }>();
  /** Whether `key` has room. With `take` false it only looks, and counts nothing. */
  return (key: string, take = true): boolean => {
    const t = now();
    if (hits.size > 5_000) for (const [k, v] of hits) if (v.until <= t) hits.delete(k);
    const h = hits.get(key);
    if (!h || h.until <= t) {
      if (take) hits.set(key, { n: 1, until: t + windowMs });
      return true;
    }
    if (!take) return h.n < limit;
    h.n++;
    return h.n <= limit;
  };
}

/** Card renders one client may cause per minute. */
export const RENDERS_PER_MINUTE = 12;
