/**
 * The glass: a faked refraction for a floating tab bar.
 *
 * Browsers cannot bend what is behind an element, but they can bend an
 * element. So the bar carries a copy of the page, shown only in a band round
 * the rim and run through an SVG displacement filter shaped like a rounded
 * bevel: lines curve in towards the edge as they do through thick glass. The
 * bevel's profile follows ybouane/liquidglass (MIT). The middle of the bar is
 * the real page behind a backdrop blur, which costs nothing and never lags a
 * scroll.
 *
 * Only what is near the bar is copied. Anything further off keeps its size
 * and loses its inside, so a long list costs what a short one does. The copy
 * cannot be pressed or read out, follows scrolling, and is made again when the
 * page changes or has scrolled most of the way out of it. The copy moves by a
 * flat translate, never translate3d: on a layer of its own Safari skips the
 * SVG filter.
 */
import { atHalfRate } from "./frameRate";

/** The depth of the bevel, in pixels: the band that bends. Under half the bar's height, so the middle stays flat. */
const RIM = 24;
/** How far the steepest part of the bevel shifts what is behind it, in pixels (--lg-bend). */
const BEND = 22;
/** How much further red bends than green, and blue less, as a share of BEND. */
const SPLIT = 0.55;
/** The blur in the middle of the bar, in pixels: the same as --lg-blur, so the rim melts into it. */
const FROST = 6;
const NS = "http://www.w3.org/2000/svg";
/** How far above and below the bar the page is copied, in pixels. */
const REACH = 480;
/** Never copied: they play, load or run. */
const SKIP = new Set(["IFRAME", "VIDEO", "AUDIO", "SCRIPT", "STYLE"]);

/** A number set in CSS on the bar, such as `--lg-bend: 22`, or a length in pixels. */
function cssNumber(el: Element, name: string, fallback: number): number {
  const n = parseFloat(getComputedStyle(el).getPropertyValue(name));
  return Number.isFinite(n) ? n : fallback;
}

/** A pill, `by` pixels inside a box of this size, as an SVG path. */
function pill(w: number, h: number, by: number): string {
  const r = h / 2 - by;
  return `M${by + r} ${by}H${w - by - r}A${r} ${r} 0 0 1 ${w - by - r} ${h - by}H${by + r}A${r} ${r} 0 0 1 ${by + r} ${by}Z`;
}

/** A faint key light from the top left, so the glass keeps its shape at rest. */
const LIGHT = { x: -0.5, y: -0.866 };
/** How far either side of the glint its light reaches along the bar, in pixels. */
const GLINT = 40;

/** Every point of the rim, once per bar size, for the light to be drawn from each frame. */
type Rim = { x: Float32Array; ny: Float32Array; key: Float32Array; edge: Float32Array; deep: Float32Array; at: Uint32Array };
type Maps = { map: string; fade: string; ring: string; rim: Rim };

/**
 * Two pictures for a pill of this size, and its rim. In `map`, red and green
 * carry how far, and which way, each point looks in towards the middle. In
 * `fade`, the opacity says how much of the middle's blur reaches it: none at
 * the edge, where glass bends sharply, all of it where the bevel ends.
 */
function bevelMaps(w: number, h: number, rimDepth = RIM, pad = 0, fine = 1, steep = 2): Maps | null {
  const canvas = document.createElement("canvas");
  /* `fine` dots to a pixel: a sharp screen shows the steps of a coarser picture in what it bends. */
  canvas.width = Math.ceil((w + 2 * pad) * fine);
  canvas.height = Math.ceil((h + 2 * pad) * fine);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(canvas.width, canvas.height);
  const soft = ctx.createImageData(canvas.width, canvas.height);
  const band = ctx.createImageData(canvas.width, canvas.height);
  const rim = { x: [] as number[], ny: [] as number[], key: [] as number[], edge: [] as number[], deep: [] as number[], at: [] as number[] };
  const r = h / 2;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const px = (x + 0.5) / fine - pad;
      const py = (y + 0.5) / fine - pad;
      /* The nearest point on the pill's spine, then distance in from the edge. */
      const cx = Math.min(Math.max(px, r), w - r);
      const dx = px - cx;
      const dy = py - r;
      const len = Math.hypot(dx, dy) || 1;
      const depth = r - len;
      /* A round bevel: steep at the edge, flat by RIM. Past the edge it carries on, so the edge itself is not stepped. */
      const t = depth < 0 ? 1 : Math.max(0, 1 - depth / rimDepth);
      /* `steep` keeps the bend to the very edge: 2 is a round bevel, more leaves the middle flatter. */
      const pull = t ** steep;
      const i = (y * canvas.width + x) * 4;
      img.data[i] = Math.round(128 - 127 * (dx / len) * pull);
      img.data[i + 1] = Math.round(128 - 127 * (dy / len) * pull);
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
      const inward = 1 - t;
      soft.data[i] = soft.data[i + 1] = soft.data[i + 2] = 255;
      const eased = inward * inward * (3 - 2 * inward);
      soft.data[i + 3] = Math.round(255 * eased);
      /* The bent copy's own opacity: all of it at the edge, none by the time the bevel ends. */
      band.data[i] = band.data[i + 1] = band.data[i + 2] = 255;
      band.data[i + 3] = Math.round(255 * (1 - eased));
      if (depth < 0 || depth > 12) continue;
      /* How squarely the bevel faces the key light, and the side facing away. */
      const facing = (dx / len) * LIGHT.x + (dy / len) * LIGHT.y;
      rim.x.push(px + pad);
      rim.ny.push(dy / len);
      rim.key.push(Math.max(0, facing) ** 2 * 0.35 + Math.max(0, -facing) * 0.15);
      rim.edge.push(Math.exp(-depth / 1.6));
      rim.deep.push(t * t * t);
      rim.at.push(i);
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = canvas.toDataURL();
  ctx.putImageData(soft, 0, 0);
  const fade = canvas.toDataURL();
  ctx.putImageData(band, 0, 0);
  return {
    map,
    fade,
    ring: canvas.toDataURL(),
    rim: {
      x: Float32Array.from(rim.x), ny: Float32Array.from(rim.ny), key: Float32Array.from(rim.key), edge: Float32Array.from(rim.edge),
      deep: Float32Array.from(rim.deep), at: Uint32Array.from(rim.at),
    },
  };
}

/**
 * The light on the glass for one frame, white only. A faint key light keeps
 * the rim's shape; the glint, at `glint` along the bar, is where the light
 * catches: a bright edge on top and a weaker one below. Colour is never
 * painted on: it comes only from the bevel splitting what passes behind.
 */
function paintLight(ctx: CanvasRenderingContext2D, img: ImageData, rim: Rim, glint: number, strength: number) {
  const d = img.data;
  d.fill(0);
  for (let k = 0; k < rim.at.length; k++) {
    const off = rim.x[k] - glint;
    const near = Math.exp(-(off * off) / (2 * GLINT * GLINT)) * strength;
    const top = rim.ny[k] < 0 ? 1 : 0.55;
    const edge = rim.edge[k];
    const a = Math.min(1, edge * rim.key[k] + near * top * (0.75 * edge + 0.2 * rim.deep[k]));
    if (a <= 0.004) continue;
    const i = rim.at[k];
    d[i] = d[i + 1] = d[i + 2] = 255;
    d[i + 3] = 255 * a;
  }
  ctx.putImageData(img, 0, 0);
}

/** One pass of the bevel for each of red, green and blue, added back together. */
function bevelFilter(id: string, { map, ring }: { map: string; ring: string }, bend = BEND, split = SPLIT, place = "", ground = "#ffffff"): string {
  /* A colour that looks past the bar's edge finds nothing there. Laid over the page colour, it finds that instead, so no colour drops out and fringes the rim. */
  const pass = (scale: number, keep: string, name: string) =>
    `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="${name}d"/>` +
    `<feFlood flood-color="${ground}" result="${name}g"/>` +
    `<feComposite in="${name}d" in2="${name}g" operator="over" result="${name}o"/>` +
    `<feColorMatrix in="${name}o" type="matrix" values="${keep} 0 0 0 1 0" result="${name}"/>`;
  return (
    /* Sized to the element: Safari places a userSpaceOnUse region by the page, not the element. */
    `<filter id="${id}" x="0" y="0" width="1" height="1" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
    `<feImage href="${map}"${place} preserveAspectRatio="none" result="map"/>` +
    pass(bend * 2 * (1 + split), "1 0 0 0 0 0 0 0 0 0 0 0 0 0 0", "r") +
    pass(bend * 2, "0 0 0 0 0 0 1 0 0 0 0 0 0 0 0", "g") +
    pass(bend * 2 * (1 - split), "0 0 0 0 0 0 0 0 0 0 0 0 1 0 0", "b") +
    /* Screen adds the three colours back; Safari does not run an arithmetic composite here. */
    `<feBlend in="r" in2="g" mode="screen" result="rg"/>` +
    `<feBlend in="rg" in2="b" mode="screen" result="lens"/>` +
    /* The bent copy thins out towards the middle, so there is no edge where it stops. Done here, not as a mask: a mask over a filtered layer costs a pass each frame. */
    `<feImage href="${ring}"${place} preserveAspectRatio="none" result="thin"/>` +
    `<feComposite in="lens" in2="thin" operator="in"/>` +
    `</filter>`
  );
}

/** No second ids or form names: a copied radio would untick the real one. */
function anonymous(el: Element) {
  el.removeAttribute("id");
  el.removeAttribute("name");
}

/**
 * A copy of `el` with only the children `near` the bar filled in. `twins`
 * remembers which copy belongs to which element, for a list that scrolls
 * inside the page.
 */
function copyNear(el: Element, near: (box: DOMRect) => boolean, twins: Map<Element, HTMLElement>): HTMLElement {
  const copy = el.cloneNode(false) as HTMLElement;
  anonymous(copy);
  twins.set(el, copy);
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      copy.append(node.cloneNode());
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const kid = node as HTMLElement;
    if (SKIP.has(kid.tagName) || kid.hasAttribute("data-liquid-glass")) continue;
    if (kid instanceof SVGElement) {
      const art = kid.cloneNode(true) as Element;
      anonymous(art);
      art.querySelectorAll("[id]").forEach(anonymous);
      copy.append(art);
      continue;
    }
    const box = kid.getBoundingClientRect();
    const look = getComputedStyle(kid);
    /* Hidden, or fixed to the screen and so not behind the bar at all. */
    if (look.display === "none" || look.position === "fixed") continue;
    if ((box.width || box.height) && !near(box)) {
      /* Too far away to show: its room is kept and nothing is drawn. */
      const room = kid.cloneNode(false) as HTMLElement;
      anonymous(room);
      Object.assign(room.style, {
        boxSizing: "border-box",
        width: `${box.width}px`,
        height: `${box.height}px`,
        minWidth: `${box.width}px`,
        minHeight: `${box.height}px`,
        flex: "none",
        visibility: "hidden",
        contain: "strict",
      });
      copy.append(room);
      continue;
    }
    const twin = copyNear(kid, near, twins);
    /* A pinned header would pin itself to the bar, so it stays in its place in the page. */
    if (look.position === "sticky") Object.assign(twin.style, { position: "relative", inset: "auto" });
    copy.append(twin);
  }
  return copy;
}

/** The page the bar floats over: `data-liquid-page="#selector"` on the bar, else <main>, else the body. */
function pageOf(host: HTMLElement): HTMLElement | null {
  const bar = host.closest<HTMLElement>("[data-liquid-glass]");
  const picked = bar?.dataset.glassPage;
  return (picked ? document.querySelector<HTMLElement>(picked) : null) ?? document.querySelector<HTMLElement>("main") ?? document.body;
}

/** Text styles a copy would otherwise lose: they come down to it from the page's own parents. */
const HANDED_DOWN = ["color", "font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing", "word-spacing", "text-transform", "text-align", "direction"];

/** How many frames are timed to tell a phone at half speed, and how often it is asked, in milliseconds. */
const TIMED = 12;
const ASK_EVERY = 4000;

/**
 * Lays the glass into `host`; the returned function takes it out. A phone at
 * half speed (Low Power Mode, or too hot) keeps the plain frosted bar and its
 * sliding highlight: the bent rim and the lens are kept in step with the page
 * by script, and at half speed they trail it. Asked again on a scroll, a press
 * and a return to the app, so the glass comes back once the phone recovers.
 */
export function glassLens(host: HTMLElement): () => void {
  /* `--lg-rainbow: 0` leaves the colour fringe out. */
  rimFine = cssNumber(host, "--lg-rainbow", 1) ? FINE : 0;
  /* The bar is solid for these two settings, so there is nothing to copy. */
  if (window.matchMedia("(prefers-contrast: more), (prefers-reduced-transparency: reduce)").matches) return () => {};
  const bar = host.closest<HTMLElement>("[data-liquid-glass]") ?? host;
  let stop: (() => void) | null = null;
  let asking = false;
  let asked = -ASK_EVERY;
  let gone = false;
  let again = 0;
  /* Last found at half speed. */
  let plain = false;
  const ask = () => {
    if (gone || asking || document.hidden || performance.now() - asked < ASK_EVERY) return;
    asking = true;
    const times: number[] = [];
    const count = (now: number) => {
      if (gone) return;
      times.push(now);
      if (times.length <= TIMED) return void requestAnimationFrame(count);
      asking = false;
      asked = performance.now();
      const half = document.hidden ? null : atHalfRate(times.slice(1).map((t, i) => t - times[i]));
      /* Unsure keeps what was decided last, and the glass if nothing was. */
      if (half !== null) plain = half;
      if (plain && stop) {
        stop();
        stop = null;
      } else if (!plain && !stop) stop = fullGlass(host);
      /* A phone still starting up can look slow: asked once more a little later, even untouched. */
      if (half && !again) again = window.setTimeout(() => ((asked = -ASK_EVERY), ask()), ASK_EVERY);
    };
    requestAnimationFrame(count);
  };
  const back = () => {
    asked = -ASK_EVERY;
    ask();
  };
  window.addEventListener("scroll", ask, { capture: true, passive: true });
  bar.addEventListener("pointerdown", ask, { passive: true });
  document.addEventListener("visibilitychange", back);
  ask();
  return () => {
    gone = true;
    window.clearTimeout(again);
    window.removeEventListener("scroll", ask, { capture: true });
    bar.removeEventListener("pointerdown", ask);
    document.removeEventListener("visibilitychange", back);
    stop?.();
  };
}

/** The bent copy of the page round the rim, and the lens. */
function fullGlass(host: HTMLElement): () => void {

  /* Three boxes: one holds the rim, one cuts the band out, one bends the copy. */
  const [bevel, band, swell] = ["lg-bevel", "lg-band", "lg-swell"].map((name) => {
    const el = document.createElement("div");
    el.className = name;
    return el;
  });
  band.append(swell);
  bevel.append(band);
  /* And the light, drawn afresh while it moves. */
  const shine = document.createElement("canvas");
  shine.className = "lg-shine";
  host.append(bevel, shine);
  /* The bar takes the colour of what is behind it, as a native bar does: the
     page again, blurred to its average and frosted, over the bent rim. */
  const tint = document.createElement("span");
  tint.className = "lg-tint";
  bevel.after(tint);
  let tintCopy: HTMLElement | null = null;
  const bend = cssNumber(host, "--lg-bend", BEND);
  const frost = cssNumber(host, "--lg-blur", FROST);
  const light = lightUp(host, shine, () => copy);
  /* The filter is redrawn whenever the bar changes size. It lives in <body>:
     Safari ignores one kept inside the bar. */
  const defs = document.createElementNS(NS, "svg");
  defs.setAttribute("aria-hidden", "true");
  Object.assign(defs.style, { position: "absolute", width: "0", height: "0", overflow: "hidden" });
  document.body.append(defs);
  const filterId = `lg-bevel-${Math.random().toString(36).slice(2, 8)}`;
  let shaped = "";

  let page: HTMLElement | null = null;
  let copy: HTMLElement | null = null;
  let twins = new Map<Element, HTMLElement>();
  /** Where each scrolling thing stood when the copy was made. */
  let stood = new Map<EventTarget, number>();
  const moved = new Set<Element>();
  let frame = 0;
  let later = 0;
  let waiting = 0;
  let screen = "";

  const build = () => {
    window.clearTimeout(later);
    waiting = 0;
    screen = location.hash;
    /* Not a copy in the bar, which carries the same class. */
    page = pageOf(host);
    twins = new Map();
    stood = new Map();
    moved.clear();
    copy = null;
    if (!page) return swell.replaceChildren();

    const bar = host.getBoundingClientRect();
    const whole = page.getBoundingClientRect();
    const near = (box: DOMRect) =>
      box.bottom > bar.top - REACH && box.top < bar.bottom + REACH && box.right > bar.left - RIM && box.left < bar.right + RIM;
    copy = copyNear(page, near, twins);
    const parents = getComputedStyle(page);
    for (const name of HANDED_DOWN) copy.style.setProperty(name, parents.getPropertyValue(name));
    Object.assign(copy.style, { position: "absolute", left: "0", top: "0", margin: "0", width: `${whole.width}px`, height: `${whole.height}px` });
    const flood = getComputedStyle(host).getPropertyValue("--lg-ground").trim() || "#ffffff";
    const size = `${Math.round(bar.width)}x${Math.round(bar.height)}|${flood}`;
    if (size !== shaped) {
      shaped = size;
      const maps = bevelMaps(bar.width, bar.height);
      swell.style.filter = "";
      if (!maps) return;
      light.shape(maps.rim, Math.ceil(bar.width), Math.ceil(bar.height));
      /* Safari draws the filter once and keeps it, so it is applied only once both pictures have loaded. */
      void Promise.all([maps.map, maps.ring].map((src) => { const img = new Image(); img.src = src; return img.decode(); }))
        .catch(() => undefined)
        .then(() => {
          if (shaped !== size) return;
          defs.innerHTML = bevelFilter(filterId, maps, bend, SPLIT, "", flood);
          /* Blurred as much as the middle, or the middle reads as a white strip
             between sharp words. After the filter, not inside it: Safari skips a blur there. */
          requestAnimationFrame(() => { if (shaped === size) swell.style.filter = `url(#${filterId}) blur(${frost}px)`; });
        });
    }
    swell.replaceChildren(copy);
    /* The colour wash can be left out with data-liquid-tint="off". */
    if (host.getAttribute("data-liquid-tint") !== "off") tintCopy = copy.cloneNode(true) as HTMLElement;
    /* The blur runs on a box the size of the bar, not on the page-sized copy inside it: that would be filtered whole on every scroll frame. */
    const veil = document.createElement("div");
    veil.className = "lg-veil";
    if (tintCopy) veil.append(tintCopy);
    tint.replaceChildren(...(tintCopy ? [veil] : []));
    for (const [from, to] of twins) {
      if (from.scrollTop || from.scrollLeft) to.scrollTo(from.scrollLeft, from.scrollTop);
    }
    place();
  };

  /* The copy sits where the page is, seen from the bar. */
  const place = () => {
    frame = 0;
    if (!page || !copy) return;
    for (const from of moved) twins.get(from)?.scrollTo(from.scrollLeft, from.scrollTop);
    moved.clear();
    const from = host.getBoundingClientRect();
    const to = page.getBoundingClientRect();
    copy.style.transform = `translate(${to.left - from.left}px, ${to.top - from.top}px)`;
    if (tintCopy) tintCopy.style.transform = copy.style.transform;
  };

  /* A page that is still changing is copied once it settles, and after a
     second at the latest, so one that never settles is still copied. */
  const rebuild = () => {
    waiting ||= Date.now();
    window.clearTimeout(later);
    later = window.setTimeout(build, Math.max(0, Math.min(200, waiting + 1000 - Date.now())));
  };

  const scrolled = (e: Event) => {
    /* The page itself scrolling says so on the document. */
    const el = e.target instanceof Element ? e.target : document.scrollingElement;
    if (!el || host.contains(el)) return;
    const at = el.scrollTop + el.scrollLeft;
    const from = stood.get(el);
    if (from === undefined) stood.set(el, at);
    /* Most of the way out of what was copied: copy where it is now. */
    else if (Math.abs(at - from) > REACH * 0.7) return build();
    if (twins.has(el)) moved.add(el);
    frame ||= requestAnimationFrame(place);
  };

  const root = document.body;
  const changes = new MutationObserver((list) => {
    // The bar's own changes (the pill, this copy) are not the page's.
    if (!list.some((m) => !(m.target as Element).closest?.("[data-liquid-glass]"))) return;
    // The last screen must not stay behind the glass while the next one loads.
    if (location.hash !== screen) {
      swell.replaceChildren();
      tint.replaceChildren();
      copy = tintCopy = null;
    }
    rebuild();
  });
  /* Only what changes the look: state flags flip as a calendar scrolls. */
  changes.observe(root, { subtree: true, childList: true, characterData: true, attributeFilter: ["class", "style", "src", "hidden", "open"] });
  const sizes = new ResizeObserver(rebuild);
  sizes.observe(host);
  window.addEventListener("scroll", scrolled, { capture: true, passive: true });
  rebuild();

  return () => {
    changes.disconnect();
    sizes.disconnect();
    window.removeEventListener("scroll", scrolled, { capture: true });
    window.clearTimeout(later);
    cancelAnimationFrame(frame);
    light.stop();
    bevel.remove();
    tint.remove();
    shine.remove();
    defs.remove();
  };
}

/**
 * The lens, modelled on the native iOS glass tab bar, and what it does:
 * - at rest the glass is plain: no glint, no colour;
 * - a finger on the bar lifts a clear lens, taller than the bar, that follows
 *   the finger from tab to tab and picks the tab it is let go over;
 * - inside it the tabs are magnified and take the chosen colour, and where its
 *   edge crosses one, that one bends and splits into red and blue, so colour
 *   appears only where something is behind the glass;
 * - moved quickly it draws out long and thin; pushed past an end it squashes
 *   and the bar stretches after it;
 * - let go, it settles on its tab and melts back into the flat highlight.
 * Springs throughout; nothing is drawn once it has settled. Reduce Motion
 * keeps plain taps and no lens.
 */
/**
 * The rainbow at the lens's rim: glass bends each colour of light by
 * a different amount, so where the rim squeezes in a dark edge from outside,
 * that edge lands in a slightly different place for red than for violet and
 * fans out into a spectrum. Nothing is drawn from a picture: every frame the
 * rim asks, for seven colours of light, what lies behind it at the place each
 * one is bent to, and paints only where they disagree. So the band follows the
 * lens's shape, its stretch and whatever it passes over, and plain ground
 * shows no colour at all, as with real glass.
 */
type RGBA = [number, number, number, number];
type Pixels = { w: number; h: number; d: Uint8ClampedArray };
type Layer =
  | { kind: "pic"; px: Pixels; fit: string; at: [number, number] }
  | { kind: "line"; stops: RGBA[]; where: number[]; dx: number; dy: number }
  | { kind: "round"; stops: RGBA[]; where: number[] };
/** A box with rounded corners: left, top, right, bottom and the corner's radius. */
type Shape = { l: number; t: number; r: number; b: number; round: number };
type Paint = { skip: boolean; bg: RGBA; layers: Layer[]; box: DOMRect; shape: Shape; clips: Shape[] };
function within(s: Shape, x: number, y: number): boolean {
  if (x < s.l || x >= s.r || y < s.t || y >= s.b) return false;
  if (!s.round) return true;
  const dx = Math.max(s.l + s.round - x, x - (s.r - s.round), 0);
  const dy = Math.max(s.t + s.round - y, y - (s.b - s.round), 0);
  return dx * dx + dy * dy <= s.round * s.round;
}
function shapeOf(box: DOMRect, look: CSSStyleDeclaration): Shape {
  const raw = look.borderTopLeftRadius;
  const n = parseFloat(raw) || 0;
  const round = Math.min(raw.includes("%") ? (n / 100) * Math.min(box.width, box.height) : n, box.width / 2, box.height / 2);
  return { l: box.left, t: box.top, r: box.right, b: box.bottom, round };
}

const COLOUR = /rgba?\([^)]*\)|color\(srgb[^)]*\)/g;
function colour(text: string): RGBA | null {
  const n = text.slice(text.indexOf("(") + 1).replace("srgb", "").split(/[\s,/]+/).filter(Boolean).map(parseFloat);
  if (n.length < 3 || n.slice(0, 3).some(Number.isNaN)) return null;
  const k = text.startsWith("color(") ? 255 : 1;
  return [n[0] * k, n[1] * k, n[2] * k, Number.isNaN(n[3] ?? 1) ? 1 : n[3] ?? 1];
}
/** A list of backgrounds, split at the commas between them and not those inside one. */
function layersOf(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && !depth) { out.push(text.slice(from, i).trim()); from = i + 1; }
  }
  out.push(text.slice(from).trim());
  return out;
}
/** A picture, small, as numbers. Null when the browser will not let it be read. */
function pixelsOf(img: HTMLImageElement): Pixels | null {
  if (!img.naturalWidth || !img.naturalHeight) return null;
  const k = Math.min(1, 160 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  try {
    g.drawImage(img, 0, 0, c.width, c.height);
    return { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data };
  } catch {
    return null;
  }
}
const pictures = new Map<string, Pixels | null>();
/** A gradient's colours and where each sits from 0 to 1. */
function stopsOf(text: string): { stops: RGBA[]; where: number[] } {
  const stops: RGBA[] = [];
  const where: number[] = [];
  for (const m of text.matchAll(COLOUR)) {
    const c = colour(m[0]);
    if (!c) continue;
    stops.push(c);
    const pc = /^\s*(-?[\d.]+)%/.exec(text.slice((m.index ?? 0) + m[0].length));
    where.push(pc ? parseFloat(pc[1]) / 100 : NaN);
  }
  /* Unplaced colours are spread evenly between their placed neighbours. */
  if (where.length && Number.isNaN(where[0])) where[0] = 0;
  if (where.length && Number.isNaN(where[where.length - 1])) where[where.length - 1] = 1;
  for (let i = 1; i < where.length; i++) {
    if (!Number.isNaN(where[i])) continue;
    let j = i;
    while (Number.isNaN(where[j])) j++;
    for (let k = i; k < j; k++) where[k] = where[i - 1] + ((where[j] - where[i - 1]) * (k - i + 1)) / (j - i + 1);
  }
  return { stops, where };
}
function along(stops: RGBA[], where: number[], t: number, out: RGBA) {
  let i = 0;
  while (i < stops.length - 2 && t > where[i + 1]) i++;
  const a = stops[i];
  const b = stops[Math.min(stops.length - 1, i + 1)];
  const span = where[Math.min(where.length - 1, i + 1)] - where[i];
  const f = span > 0 ? Math.min(1, Math.max(0, (t - where[i]) / span)) : t > where[i] ? 1 : 0;
  /* Colours meet with their opacity counted in, as the browser does it. */
  const al = a[3] + (b[3] - a[3]) * f;
  const wa = a[3] * (1 - f);
  const wb = b[3] * f;
  const sum = wa + wb || 1;
  out[0] = (a[0] * wa + b[0] * wb) / sum;
  out[1] = (a[1] * wa + b[1] * wb) / sum;
  out[2] = (a[2] * wa + b[2] * wb) / sum;
  out[3] = al;
}

/** How finely the ground behind the bar is asked after, and how far past the bar, in pixels. */
const GRID = 2;
const FAR = 80;
/** The page itself is asked what is where only this often, in pixels: between, the answers' shapes are worked out. */
const COARSE = 8;

/**
 * The colour of the page behind and round the bar, point by point. Each point
 * is asked of the page once (what is there, its ground, its gradient or its
 * picture) and kept until the next press, so a frame costs only the few points
 * the lens has newly reached. Words and hairlines are too fine to count.
 */
function groundBehind(row: HTMLElement) {
  let cols = 0;
  let rows = 0;
  let left = 0;
  let top = 0;
  let W = 0;
  let H = 0;
  let data = new Float32Array(0);
  let known = new Uint8Array(0);
  let seen = new Map<Element, Paint>();
  let bar: RGBA = [255, 255, 255, 1];
  const tmp: RGBA = [0, 0, 0, 0];
  const paintOf = (el: Element): Paint => {
    const had = seen.get(el);
    if (had) return had;
    const look = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    const paint: Paint = { skip: !!el.closest("[data-liquid-glass]") || look.visibility === "hidden", bg: colour(look.backgroundColor) ?? [0, 0, 0, 0], layers: [], box, shape: shapeOf(box, look), clips: [] };
    seen.set(el, paint);
    if (paint.skip) return paint;
    /* Whatever cuts its parent off cuts it off too. */
    const up = el.parentElement;
    if (up && up !== document.documentElement) {
      const parent = paintOf(up);
      paint.clips = parent.clips;
      if (getComputedStyle(up).overflowX !== "visible") paint.clips = [...parent.clips, parent.shape];
    }
    if (el instanceof HTMLImageElement && el.complete) {
      const src = el.currentSrc || el.src;
      if (!pictures.has(src)) pictures.set(src, pixelsOf(el));
      const px = pictures.get(src);
      const [x, y] = look.objectPosition.split(" ").map(parseFloat);
      if (px) paint.layers.push({ kind: "pic", px, fit: look.objectFit, at: [Number.isNaN(x) ? 50 : x, Number.isNaN(y) ? 50 : y] });
    }
    if (look.backgroundImage && look.backgroundImage !== "none") {
      const sizes = layersOf(look.backgroundSize);
      const places = layersOf(look.backgroundPosition);
      layersOf(look.backgroundImage).forEach((text, i) => {
        const url = /^url\(["']?(.*?)["']?\)$/.exec(text);
        if (url) {
          const src = url[1];
          if (!pictures.has(src)) {
            /* Read once it has loaded: until then this ground counts as plain. */
            pictures.set(src, null);
            const img = new Image();
            img.onload = () => { pictures.set(src, pixelsOf(img)); stale = true; };
            img.src = src;
          }
          const px = pictures.get(src);
          const [x, y] = (places[i % places.length] ?? "").split(" ").map(parseFloat);
          const size = sizes[i % sizes.length] ?? "";
          if (px) paint.layers.push({ kind: "pic", px, fit: size === "contain" ? "contain" : size.startsWith("100% 100%") ? "fill" : "cover", at: [Number.isNaN(x) ? 50 : x, Number.isNaN(y) ? 50 : y] });
          return;
        }
        const { stops, where } = stopsOf(text);
        if (!stops.length) return;
        if (text.startsWith("linear-gradient")) {
          const deg = /\(\s*(-?[\d.]+)deg/.exec(text);
          const to = /\(\s*to ([a-z ]+),/.exec(text);
          let dx = 0;
          let dy = 1;
          if (deg) { const a = (parseFloat(deg[1]) * Math.PI) / 180; dx = Math.sin(a); dy = -Math.cos(a); }
          else if (to) { dx = to[1].includes("right") ? 1 : to[1].includes("left") ? -1 : 0; dy = to[1].includes("bottom") ? 1 : to[1].includes("top") ? -1 : 0; }
          paint.layers.push({ kind: "line", stops, where, dx, dy });
        } else if (text.startsWith("radial-gradient")) paint.layers.push({ kind: "round", stops, where });
      });
    }
    return paint;
  };

  /* One layer of one element at a point of the screen; false where it has nothing there. */
  const layerAt = (l: Layer, box: DOMRect, vx: number, vy: number): boolean => {
    const u = vx - box.left;
    const v = vy - box.top;
    if (l.kind === "pic") {
      const kx = box.width / l.px.w;
      const ky = box.height / l.px.h;
      const sx = l.fit === "fill" ? kx : l.fit === "contain" || l.fit === "scale-down" ? Math.min(kx, ky) : Math.max(kx, ky);
      const sy = l.fit === "fill" ? ky : sx;
      const ix = Math.floor((u - ((box.width - l.px.w * sx) * l.at[0]) / 100) / sx);
      const iy = Math.floor((v - ((box.height - l.px.h * sy) * l.at[1]) / 100) / sy);
      if (ix < 0 || iy < 0 || ix >= l.px.w || iy >= l.px.h) return false;
      const i = (iy * l.px.w + ix) * 4;
      tmp[0] = l.px.d[i]; tmp[1] = l.px.d[i + 1]; tmp[2] = l.px.d[i + 2]; tmp[3] = l.px.d[i + 3] / 255;
      return true;
    }
    if (l.kind === "line") {
      const len = Math.hypot(l.dx, l.dy) || 1;
      const dx = l.dx / len;
      const dy = l.dy / len;
      const run = Math.abs(box.width * dx) + Math.abs(box.height * dy) || 1;
      along(l.stops, l.where, 0.5 + ((u - box.width / 2) * dx + (v - box.height / 2) * dy) / run, tmp);
      return true;
    }
    along(l.stops, l.where, Math.hypot((u - box.width / 2) / (box.width / 2 || 1), (v - box.height / 2) / (box.height / 2 || 1)) / Math.SQRT2, tmp);
    return true;
  };

  let stale = false;
  /* What the page has at each coarse point, front to back. The same pile is one list, however often it is met. */
  let piles: (Paint[] | undefined)[] = [];
  let pileCols = 0;
  let kinds = new Map<string, Paint[]>();
  let ids = new Map<Paint, number>();
  const pileAt = (cx: number, cy: number): Paint[] => {
    const k = cy * pileCols + cx;
    let pile = piles[k];
    if (pile) return pile;
    pile = [];
    let key = "";
    for (const el of document.elementsFromPoint(left + cx * COARSE - FAR, top + cy * COARSE - FAR)) {
      const p = paintOf(el);
      if (p.skip || (!p.layers.length && p.bg[3] <= 0)) continue;
      let id = ids.get(p);
      if (id === undefined) { id = ids.size; ids.set(p, id); }
      key += id + ",";
      pile.push(p);
    }
    const same = kinds.get(key);
    if (same) pile = same;
    else kinds.set(key, pile);
    piles[k] = pile;
    return pile;
  };
  const has = (p: Paint, vx: number, vy: number) => {
    if (!within(p.shape, vx, vy)) return false;
    for (const c of p.clips) if (!within(c, vx, vy)) return false;
    return true;
  };
  /* The four coarse points round a spot: the pile that knows most about it answers. */
  const pick = (vx: number, vy: number) => {
    const gx = (vx - left + FAR) / COARSE;
    const gy = (vy - top + FAR) / COARSE;
    const cx = Math.floor(gx);
    const cy = Math.floor(gy);
    const nx = gx - cx < 0.5 ? 0 : 1;
    const ny = gy - cy < 0.5 ? 0 : 1;
    let best = pileAt(cx + nx, cy + ny);
    let most = -1;
    for (let n = 0; n < 4; n++) {
      const pile = n === 0 ? best : pileAt(cx + (n & 1 ? 1 - nx : nx), cy + (n & 2 ? 1 - ny : ny));
      if (n && pile === best) continue;
      let count = 0;
      for (const p of pile) if (has(p, vx, vy)) count++;
      if (count > most) { most = count; best = pile; }
    }
    return best;
  };
  /* Four askings round the spot, evened out, so a curved edge behind the lens is soft and never stepped.
     One pile answers all four: they are half a pixel apart. */
  const askSoft = (x: number, y: number, i: number) => {
    const best = pick(x, y);
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let n = 0; n < 4; n++) {
      const vx = x + (n & 1 ? 0.5 : -0.5);
      const vy = y + (n & 2 ? 0.5 : -0.5);
      let r = 0;
      let g = 0;
      let b = 0;
      let rest = 1;
      for (const p of best) {
        if (!has(p, vx, vy)) continue;
        for (const l of p.layers) {
          if (!layerAt(l, p.box, vx, vy)) continue;
          const a = rest * tmp[3];
          r += a * tmp[0]; g += a * tmp[1]; b += a * tmp[2]; rest -= a;
        }
        if (p.bg[3] > 0) {
          const a = rest * p.bg[3];
          r += a * p.bg[0]; g += a * p.bg[1]; b += a * p.bg[2]; rest -= a;
        }
        if (rest < 0.02) break;
      }
      sr += r + rest * 255;
      sg += g + rest * 255;
      sb += b + rest * 255;
    }
    data[i] = sr / 4;
    data[i + 1] = sg / 4;
    data[i + 2] = sb / 4;
  };
  /* The rows the lens has asked about, and the column it asked last: where it will ask next. */
  let lo = 0;
  let hi = -1;
  let near = 0;
  let warmed = false;
  const forget = () => {
    lo = 0;
    hi = -1;
    warmed = false;
    known.fill(0);
    seen = new Map();
    piles = [];
    kinds = new Map();
    ids = new Map();
  };

  return {
    /** Forget everything: the page may have changed since the last press. */
    reset(ground: RGBA | null) {
      const box = row.getBoundingClientRect();
      left = box.left;
      top = box.top;
      W = row.offsetWidth;
      H = row.offsetHeight;
      cols = Math.ceil((W + 2 * FAR) / GRID) + 1;
      rows = Math.ceil((H + 2 * FAR) / GRID) + 1;
      pileCols = Math.ceil((W + 2 * FAR) / COARSE) + 3;
      if (data.length !== cols * rows * 3) { data = new Float32Array(cols * rows * 3); known = new Uint8Array(cols * rows); }
      forget();
      stale = false;
      if (ground) bar = ground;
    },
    /** True once, after a picture has arrived that earlier answers lacked. */
    refreshed() {
      if (!stale) return false;
      forget();
      stale = false;
      return true;
    },
    /** Asks ahead, nearest the lens first, for a few milliseconds a frame, so a fast sweep finds the page already known. */
    warm(ms: number) {
      if (warmed || hi < lo) return;
      const until = performance.now() + ms;
      for (let d = 0; d < cols; d++) {
        for (const ix of [near - d, near + 1 + d]) {
          if (ix < 0 || ix >= cols) continue;
          for (let iy = lo; iy <= hi; iy++) {
            const k = iy * cols + ix;
            if (!known[k]) { known[k] = 1; askSoft(left + ix * GRID - FAR, top + iy * GRID - FAR, k * 3); }
          }
        }
        if (performance.now() > until) return;
      }
      warmed = true;
    },
    /** The colour at a point given from the bar's corner, into `out` at `o`: the bar's own ground over it, the page round it. */
    at(x: number, y: number, out: Float32Array, o: number) {
      /* How far inside the bar's pill, softened over a pixel. */
      const r = H / 2;
      const cx = Math.min(Math.max(x, r), W - r);
      const cover = Math.min(1, Math.max(0, r - Math.hypot(x - cx, y - r) + 0.5)) * bar[3];
      let pr = 255;
      let pg = 255;
      let pb = 255;
      if (cover < 0.999) {
        const gx = Math.min(cols - 1.001, Math.max(0, (x + FAR) / GRID));
        const gy = Math.min(rows - 1.001, Math.max(0, (y + FAR) / GRID));
        const ix = gx | 0;
        const iy = gy | 0;
        const fx = gx - ix;
        const fy = gy - iy;
        const k = iy * cols + ix;
        near = ix;
        if (hi < lo) { lo = iy; hi = iy + 1; }
        else if (iy < lo) { lo = iy; warmed = false; }
        else if (iy + 1 > hi) { hi = iy + 1; warmed = false; }
        if (!known[k]) { known[k] = 1; askSoft(left + ix * GRID - FAR, top + iy * GRID - FAR, k * 3); }
        if (!known[k + 1]) { known[k + 1] = 1; askSoft(left + (ix + 1) * GRID - FAR, top + iy * GRID - FAR, (k + 1) * 3); }
        if (!known[k + cols]) { known[k + cols] = 1; askSoft(left + ix * GRID - FAR, top + (iy + 1) * GRID - FAR, (k + cols) * 3); }
        if (!known[k + cols + 1]) { known[k + cols + 1] = 1; askSoft(left + (ix + 1) * GRID - FAR, top + (iy + 1) * GRID - FAR, (k + cols + 1) * 3); }
        const a = k * 3;
        const b = a + 3;
        const c = a + cols * 3;
        const d = c + 3;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        pr = data[a] * w00 + data[b] * w10 + data[c] * w01 + data[d] * w11;
        pg = data[a + 1] * w00 + data[b + 1] * w10 + data[c + 1] * w01 + data[d + 1] * w11;
        pb = data[a + 2] * w00 + data[b + 2] * w10 + data[c + 2] * w01 + data[d + 2] * w11;
      }
      const cr = pr + (bar[0] - pr) * cover;
      const cg = pg + (bar[1] - pg) * cover;
      const cb = pb + (bar[2] - pb) * cover;
      out[o] = cr;
      out[o + 1] = cg;
      out[o + 2] = cb;
    },
  };
}

/** Seven colours of light, red to violet, as shares of red, green and blue that add up to white. */
const SPECTRUM = (() => {
  const hues = [[1, 0, 0], [1, 0.5, 0], [1, 1, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1], [0.5, 0, 1]];
  const sum = [0, 1, 2].map((c) => hues.reduce((n, h) => n + h[c], 0));
  return Float32Array.from(hues.flatMap((h) => h.map((v, c) => v / sum[c])));
})();
/** How much further red bends than the middle of the spectrum, and violet less, as a share of the bend. */
const SPREAD = 0.45;
/** The colours between red, the middle and violet. */
const BETWEEN = [1, 2, 3, 4, 5];
/** The lip of the lens: this many pixels at the very edge look in, by up to LOOK_IN, before the rim looks out. */
const LIP = 3.5;
/** A sliver of clear glass at the very edge, before the lip begins to turn. */
const SLIVER = 2.5;
const LOOK_IN = 11;
/** The lip turns sharply, which squeezes its colours thin: they are spread this much wider to show. */
const LIP_SPLIT = 2.2;
/** How much richer than plain arithmetic the colours are painted, as real glass looks. */
const RICH = 1.35;
/** Round the lens's ends the colours spread this much wider again, as real glass does. */
const END_SPLIT = 2.6;
const END_RICH = 0.5;
/** The outer share of the bevel is veiled in the ground's own colour, wholly for the outer part of that: words and
    drawings squeezed into the rim smear away before they can show twice. */
const VEIL = 0.5;
const VEIL_WHOLE = 0.4;
/** How much of the page's own colour the glass of the lifted lens lays over what is behind it. Matches .lg-drop-bend::after. */
const LENS_WASH = 0.4;
/** The rainbow is drawn at this many dots to a pixel. */
const FINE = 2;
/** A slow device draws it coarser, and one slower still goes without: found out from the first frames and kept. */
let rimFine = FINE;
/** Room round the lens for its rim to look out past its edge, in pixels. */
const ROOM = 48;
const SPILL = 16;
/** The real icons and words give way to the lens's own this many pixels inside its edge. */
const JOIN = 2;
/** The lens's bevel reaches this share of its height in from the edge. */
const RIM_SHARE = 0.28;
/** How sharply the lens keeps its bend to its edge, so the icons and words inside stay straight. */
const STEEP = 3.5;
/** How far out past its edge the lens's rim looks, in pixels. */
const LOOK_OUT = 14;

function lightUp(host: HTMLElement, canvas: HTMLCanvasElement, pageCopy: () => HTMLElement | null) {
  const row = host.parentElement;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const ctx = canvas.getContext("2d");
  let rim: Rim | null = null;
  let img: ImageData | null = null;

  /* The lens: a box that clips a magnified, recoloured copy of the tabs. */
  const drop = document.createElement("span");
  drop.className = "lg-drop";
  drop.setAttribute("aria-hidden", "true");
  drop.inert = true;
  /* The rim bends outwards, as a real lens does, so it shows what lies just
     past its edge squeezed in, split into colour: the bent box is larger than
     the lens by ROOM all round, and the lens cuts it back to its shape. */
  const bend = document.createElement("span");
  bend.className = "lg-drop-bend";
  const inside = document.createElement("span");
  inside.className = "lg-drop-in";
  bend.append(inside);
  /* The rainbow, painted over the bent copy: see groundBehind. */
  const rainbow = document.createElement("canvas");
  rainbow.className = "lg-drop-rainbow";
  const ink = rainbow.getContext("2d");
  const ground = row ? groundBehind(row) : null;
  /* Every dot of the rim that bends enough to split light: where it is, which way it looks out, and how far. */
  let dots: { at: Uint32Array; x: Float32Array; y: Float32Array; nx: Float32Array; ny: Float32Array; lx: Float32Array; ly: Float32Array; turn: Float32Array; veil: Float32Array; warm: Float32Array } | null = null;
  let sheet: ImageData | null = null;
  let inked = "";
  const light7 = new Float32Array(21);
  const shown3 = new Float32Array(3);
  /* The tabs' icons and words in the chosen colour, over the glass and never bent: they stand exactly on the real
     ones, so a mark half under the lens is one mark that changes colour at the cut. */
  const marksLayer = document.createElement("span");
  marksLayer.className = "lg-drop-marks";
  drop.append(bend, rainbow, marksLayer);
  /* Straight after the bar's glass and under the highlight and the button:
     Safari skips an SVG filter on a layer of its own, and anything drawn over
     a layer of its own becomes one. */
  host.after(drop);
  const defs = document.createElementNS(NS, "svg");
  defs.setAttribute("aria-hidden", "true");
  Object.assign(defs.style, { position: "absolute", width: "0", height: "0", overflow: "hidden" });
  document.body.append(defs);
  const filterId = `lg-drop-${Math.random().toString(36).slice(2, 8)}`;
  let dropSize = "";

  let held = false;
  let shown = false;
  let from = 0;
  let travelled = 0;
  let finger = 0;
  /* A tap's tab: the lens flies to it, held up, then comes down on it. */
  let aim: HTMLElement | null = null;
  let flying = false;
  let home: HTMLElement | null = null;
  let x = 0;
  let v = 0;
  let w = 0;
  let h = 0;
  let cy = 0;
  let glow = 0;
  /* 0 still, 1 lifted: the flat highlight and the lens are one thing, and this is how far it has risen. */
  let lift = 0;
  let lv = 0;
  /* How far the lens is stretched along the bar by speed: a loose spring, so a sudden stop wobbles it. */
  let st = 0;
  let sv = 0;
  let restW = 0;
  let restH = 0;
  let frame = 0;
  let last = 0;
  let painted = "";
  /* The copy's icons and words, in the order of the real ones. */
  let twins: HTMLElement[] = [];
  /* The page inside the lens, and the copy of it that was taken. */
  let pageBox: HTMLElement | null = null;
  let pageWas: HTMLElement | null = null;

  const pillEl = () => row?.querySelector<HTMLElement>(".lg-pill") ?? null;
  const marks = () => [...(row?.querySelectorAll<HTMLElement>(".lg-mark") ?? [])].filter((el) => !drop.contains(el));
  const tabs = () => [...(row?.querySelectorAll<HTMLElement>(".lg-tab") ?? [])].filter((el) => !drop.contains(el));
  const rowBox = () => row?.getBoundingClientRect() ?? new DOMRect();
  const centreOf = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.left + r.width / 2 - rowBox().left;
  };
  const nearestTab = (at: number) =>
    tabs().reduce<HTMLElement | null>((best, t) => (!best || Math.abs(centreOf(t) - at) < Math.abs(centreOf(best) - at) ? t : best), null);

  /* A fresh copy of the tabs for the lens to magnify, with nothing in it that can be pressed or read out twice. */
  const fill = () => {
    if (!row) return;
    /* The page round the bar, for the rim to bend. Over the bar the tabs'
       own ground lets only a little of it through, as the bar's glass does. */
    const W = row.offsetWidth;
    const H = row.offsetHeight;
    const around = document.createElement("span");
    around.className = "lg-drop-page";
    const page = pageCopy();
    if (page) around.append(page.cloneNode(true));
    pageBox = around;
    pageWas = page;
    Object.assign(around.style, { width: `${W}px`, height: `${H}px` });
    const copy = row.cloneNode(true) as HTMLElement;
    copy.querySelectorAll(".lg-lens, .lg-pill, .lg-drop").forEach((el) => el.remove());
    copy.querySelectorAll("[id]").forEach(anonymous);
    copy.removeAttribute("data-liquid-glass");
    Object.assign(copy.style, { position: "absolute", left: "0", top: "0", width: `${row.offsetWidth}px`, height: `${row.offsetHeight}px`, background: `color-mix(in srgb, var(--lg-ground) ${LENS_WASH * 100}%, transparent)`, borderRadius: "999px", boxShadow: "none", backdropFilter: "none", webkitBackdropFilter: "none", pointerEvents: "none", translate: "none", scale: "none" });
    inside.replaceChildren(around, copy);
    /* The bent copy keeps the tabs' ground only; their icons and words go in the layer over the glass. */
    copy.querySelectorAll<HTMLElement>(".lg-mark").forEach((el) => { el.style.visibility = "hidden"; });
    const plain = row.cloneNode(true) as HTMLElement;
    plain.querySelectorAll(".lg-lens, .lg-pill, .lg-drop").forEach((el) => el.remove());
    plain.querySelectorAll("[id]").forEach(anonymous);
    plain.removeAttribute("data-liquid-glass");
    Object.assign(plain.style, { position: "absolute", left: "0", top: "0", width: `${W}px`, height: `${H}px`, background: "none", borderColor: "transparent", boxShadow: "none", backdropFilter: "none", webkitBackdropFilter: "none", pointerEvents: "none", translate: "none", scale: "none" });
    Object.assign(marksLayer.style, { width: `${W}px`, height: `${H}px` });
    marksLayer.replaceChildren(plain);
    twins = [...plain.querySelectorAll<HTMLElement>(".lg-mark")];
    /* A badge is never the copy's: the real one stands whole over the lens. */
    plain.querySelectorAll<HTMLElement>("[data-badge]").forEach((el) => { el.style.visibility = "hidden"; });
    /* The fringe is worked out against the glass as drawn, so it is told the wash; the wash itself is one
       layer over the whole lens (.lg-drop-bend::after), so it has no edge where the bar's own ends. */
    ground?.reset(colour(getComputedStyle(copy).backgroundColor));
    copy.style.background = "none";
    inked = "";
    const size = `${Math.round(w)}x${Math.round(h)}`;
    if (size !== dropSize) {
      dropSize = size;
      const maps = bevelMaps(w, h, h * RIM_SHARE, ROOM, Math.min(3, Math.ceil(window.devicePixelRatio || 1)), STEEP);
      shapeRainbow();
      Object.assign(bend.style, { left: `${-ROOM}px`, top: `${-ROOM}px`, width: `${w + 2 * ROOM}px`, height: `${h + 2 * ROOM}px`, filter: "" });
      /* As with the bar: Safari keeps a filter drawn before its picture loaded, blank. */
      if (maps) {
        const img = new Image();
        img.src = maps.map;
        void img.decode().catch(() => undefined).then(() => {
          if (dropSize !== size) return;
          /* Negative, so the rim looks out. Safari measures the picture from the lens, not from its margin. */
          defs.innerHTML =
            `<filter id="${filterId}" x="0" y="0" width="1" height="1" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
            `<feImage href="${maps.map}" x="${-ROOM}" y="${-ROOM}" width="${Math.ceil(w + 2 * ROOM)}" height="${Math.ceil(h + 2 * ROOM)}" preserveAspectRatio="none" result="map"/>` +
            `<feDisplacementMap in="SourceGraphic" in2="map" scale="${-2 * LOOK_OUT}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
          requestAnimationFrame(() => {
            if (dropSize === size) bend.style.filter = `url(#${filterId})`;
          });
        });
      }
    }
  };

  /* The rim's dots, once per lens size. The same bevel as the bending picture, so the two agree. */
  const shapeRainbow = () => {
    if (!rimFine) return;
    rainbow.width = Math.ceil(w * rimFine);
    rainbow.height = Math.ceil(h * rimFine);
    sheet = ink?.createImageData(rainbow.width, rainbow.height) ?? null;
    const list: number[][] = [[], [], [], [], [], [], [], [], [], []];
    const r = h / 2;
    for (let j = 0; j < rainbow.height; j++) {
      for (let i = 0; i < rainbow.width; i++) {
        const px = (i + 0.5) / rimFine;
        const py = (j + 0.5) / rimFine;
        const dx = px - Math.min(Math.max(px, r), w - r);
        const dy = py - r;
        const len = Math.hypot(dx, dy) || 1;
        const t = Math.max(0, 1 - (r - len) / (h * RIM_SHARE));
        const pull = t ** STEEP;
        if (len > r || (pull < 0.02 && r - len > SLIVER + LIP)) continue;
        list[0].push((j * rainbow.width + i) * 4);
        list[1].push(px - w / 2);
        list[2].push(py - h / 2);
        const out = pull * LOOK_OUT;
        list[3].push((dx / len) * out);
        list[4].push((dy / len) * out);
        /* The lip: the last few pixels turn from looking in to looking out, so the edge itself stays light. */
        const u = Math.min(1, Math.max(0, r - len - SLIVER) / LIP);
        const lip = -LOOK_IN + (out + LOOK_IN) * u * u * (3 - 2 * u);
        list[5].push((dx / len) * lip);
        list[6].push((dy / len) * lip);
        /* Looking in, the colours fall the other way round: red on the outside, as on real glass. */
        /* Round the far end they turn over, so one end runs warm and the other cool, as real glass does. */
        const v = Math.max(0, (u - 0.55) / 0.45);
        list[7].push((-LIP_SPLIT + (1 + LIP_SPLIT) * v * v * (3 - 2 * v)) * (1 + END_SPLIT * Math.abs(dx / len)) * (dx > 0 ? 1 - 2 * Math.min(1, (dx / len) * 4) : 1));
        const e = Math.min(1, Math.max(0, 1 - (r - len) / (h * RIM_SHARE * VEIL)) / (1 - VEIL_WHOLE));
        /* Above and below, the whole bevel is painted from the smooth ground, so a corner behind it never breaks up. */
        const up = Math.min(1, Math.abs(dy / len) * 1.6);
        const whole = Math.min(1, t / 0.4);
        list[8].push(Math.max(e * e * (3 - 2 * e), up * up * (3 - 2 * up) * whole * whole * (3 - 2 * whole)));
        /* Along the straight run only red and orange part from the rest; the full spread is kept for the ends. */
        const end = Math.min(1, Math.abs(dx / len) * 2.5);
        list[9].push(1 - end * end * (3 - 2 * end));
      }
    }
    dots = {
      at: Uint32Array.from(list[0]), x: Float32Array.from(list[1]), y: Float32Array.from(list[2]), nx: Float32Array.from(list[3]), ny: Float32Array.from(list[4]),
      lx: Float32Array.from(list[5]), ly: Float32Array.from(list[6]), turn: Float32Array.from(list[7]), veil: Float32Array.from(list[8]), warm: Float32Array.from(list[9]),
    };
    inked = "";
  };

  /* One frame of the rainbow, for a lens centred `at` along the bar, stretched by sx and sy. */
  const paintRainbow = (at: number, sx: number, sy: number, mag: number, spread: number, strength: number) => {
    if (!ink || !sheet || !dots || !ground || !rimFine) return;
    const fresh = ground.refreshed();
    const key = `${at.toFixed(1)}:${sx.toFixed(3)}:${sy.toFixed(3)}:${spread.toFixed(3)}:${strength.toFixed(2)}`;
    if (key === inked && !fresh) return;
    inked = key;
    const d = sheet.data;
    d.fill(0);
    const kx = sx / mag;
    const ky = sy / mag;
    const c = light7;
    for (let k = 0; k < dots.at.length; k++) {
      const bx = dots.nx[k] * kx;
      const by = dots.ny[k] * ky;
      /* What the bent copy shows here already. */
      const sx0 = at + dots.x[k] * kx + bx;
      const sy0 = cy + dots.y[k] * ky + by;
      ground.at(sx0, sy0, shown3, 0);
      /* Where the middle of the spectrum lands, and how far red and violet land either side of it. */
      const x0 = at + (dots.x[k] + dots.lx[k]) * kx;
      const y0 = cy + (dots.y[k] + dots.ly[k]) * ky;
      const fx = bx * spread * dots.turn[k];
      const fy = by * spread * dots.turn[k];
      /* Red and violet first: where they see the same as the copy shows, so does every colour between. */
      ground.at(x0 + fx, y0 + fy, c, 0);
      const warm = dots.warm[k];
      const far = -1 + (2 / 3) * warm;
      ground.at(x0 + fx * far, y0 + fy * far, c, 18);
      /* Only where the colours part. Flat ground gets nothing, and so does a gradient: the copy draws it
         better than this can, and a guess at it laid over the copy shows as a ring. */
      if (Math.abs(c[0] - c[18]) + Math.abs(c[1] - c[19]) + Math.abs(c[2] - c[20]) < 4) continue;
      for (const n of BETWEEN) {
        let f = 1 - n / 3;
        if (n >= 2) f += (-1 / 3 - f) * warm;
        ground.at(x0 + fx * f, y0 + fy * f, c, n * 3);
      }
      let r = 0;
      let g = 0;
      let b = 0;
      for (let n = 0; n < 21; n += 3) {
        r += c[n] * SPECTRUM[n];
        g += c[n + 1] * SPECTRUM[n + 1];
        b += c[n + 2] * SPECTRUM[n + 2];
      }
      const grey = (r + g + b) / 3;
      /* Richer still round the ends, where the fans are strongest. */
      const rich = RICH * (1 + END_RICH * (1 - warm));
      r = grey + (r - grey) * rich;
      g = grey + (g - grey) * rich;
      b = grey + (b - grey) * rich;
      /* The least paint that turns what the bent copy shows there into these colours: a veil where they
         differ a little, solid only where they differ wholly. So a hair's disagreement with the copy
         stays a tint and never a second outline. */
      /* What the same seven samples give with no parting: the spectrum's own average, enriched the same way.
         Only the difference from it is painted, so whatever the guess gets wrong cancels out. */
      let ar = 0;
      let ag = 0;
      let ab = 0;
      for (let n = 0; n < 21; n += 3) {
        ar += c[n];
        ag += c[n + 1];
        ab += c[n + 2];
      }
      ar /= 7;
      ag /= 7;
      ab /= 7;
      const agrey = (ar + ag + ab) / 3;
      ar = agrey + (ar - agrey) * rich;
      ag = agrey + (ag - agrey) * rich;
      ab = agrey + (ab - agrey) * rich;
      const dr = (r - ar) * strength;
      const dg = (g - ag) * strength;
      const db = (b - ab) * strength;
      /* At the edge more than the least, so words squeezed into the rim fade into the ground. */
      const a = Math.min(1, Math.max(
        dr > 0 ? dr / (256 - shown3[0]) : -dr / (shown3[0] + 1),
        dg > 0 ? dg / (256 - shown3[1]) : -dg / (shown3[1] + 1),
        db > 0 ? db / (256 - shown3[2]) : -db / (shown3[2] + 1),
      ));
      if (a < 0.03) continue;
      const i = dots.at[k];
      d[i] = shown3[0] + dr / a;
      d[i + 1] = shown3[1] + dg / a;
      d[i + 2] = shown3[2] + db / a;
      d[i + 3] = 255 * a;
    }
    ink.putImageData(sheet, 0, 0);
  };

  /* How long the rainbow takes here. The first paints of a press learn the page and are not counted;
     if the next few still take too long, it is drawn at half the dots, and failing that left out. */
  let paints = 0;
  let spent = 0;
  let slow = 0;
  const weigh = (ms: number) => {
    if (!rimFine || ms === 0) return;
    paints++;
    if (paints <= 3) return;
    spent += ms;
    if (paints < 11) return;
    const each = spent / (paints - 3);
    paints = spent = 0;
    /* Twice running, so one busy moment on a quick phone changes nothing. */
    slow = each < 8 ? 0 : slow + 1;
    if (slow < 2) return;
    slow = 0;
    rimFine = rimFine > 1 ? 1 : 0;
    if (rimFine) shapeRainbow();
    else ink?.clearRect(0, 0, rainbow.width, rainbow.height);
  };

  /* The real tabs are cut away where the lens covers them, so the lens shows only its magnified copy. */
  const uncover = (from: number, to: number, sy = 1) => {
    /* The cut is a little inside the lens, where its rim has hardly begun to bend, so copy and real mark meet. */
    const box = rowBox();
    const base = box.left;
    const real = marks();
    const paired = twins.length === real.length;
    for (const [i, mark] of real.entries()) {
      /* A pressed tab shrinks; under the lens it keeps its size, or its two halves would not meet. */
      const still = shown ? "none" : "";
      const tab = mark.closest<HTMLElement>(".lg-tab");
      if (tab && tab.style.scale !== still) tab.style.scale = still;
      const drawing = mark.querySelector<SVGElement>("svg");
      if (drawing && drawing.style.scale !== still) drawing.style.scale = still;
      let clip = "";
      /* The copy keeps only what the real mark loses, so the rim never shows the part still standing outside. */
      let keep = "";
      if (shown) {
        /* Room round the mark for what overhangs it, such as a badge at the icon's shoulder. */
        const b = mark.getBoundingClientRect();
        const a = b.left - base - SPILL;
        const z = b.right - base + SPILL;
        const wide = b.width + 2 * SPILL;
        /* The lens's end is round: the cut is upright, just inside the edge at the mark's top or bottom, whichever
           is further from the lens's middle. */
        /* A badge stands higher than its icon, and counts. */
        const badge = mark.querySelector("[data-badge]")?.getBoundingClientRect();
        const top = Math.min(b.top, badge?.top ?? b.top) - box.top - cy;
        const bottom = Math.max(b.bottom, badge?.bottom ?? b.bottom) - box.top - cy;
        const far = Math.max(Math.abs(top), Math.abs(bottom)) / sy;
        const deep = h / 2 - JOIN;
        const join = Math.min((to - from) / 2, ((h / 2 - Math.sqrt(Math.max(0, deep * deep - far * far))) * (to - from)) / w);
        let l = from + join;
        let r = to - join;
        /* A badge is never cut through: the cut steps past it, and the real badge stands whole. */
        if (badge) {
          if (l > badge.left - base && l < badge.right - base) l = badge.right - base;
          if (r > badge.left - base && r < badge.right - base) r = badge.left - base;
        }
        /* A mark the lens does not reach is not in the copy at all. */
        keep = "inset(50%)";
        if (r > a && l < z && l < r) {
          /* The real mark keeps both sides of the lens: a window is cut out of it, never the whole mark. */
          const x1 = Math.max(-SPILL, l - a - SPILL).toFixed(1);
          const x2 = Math.min(wide - SPILL, r - a - SPILL).toFixed(1);
          const y1 = -SPILL;
          const y2 = (b.height + SPILL).toFixed(1);
          const x0 = -SPILL;
          const x3 = (wide - SPILL).toFixed(1);
          /* A badge inside the window is left standing: an island in the cut, the badge's own round shape. */
          let island = "";
          if (badge && badge.left - base >= l && badge.right - base <= r) {
            const rad = badge.height / 2 + 1.5;
            const mid = (badge.top + badge.bottom) / 2 - b.top;
            const ends = [badge.right - b.left - badge.height / 2, badge.left - b.left + badge.height / 2];
            const round: string[] = [];
            for (let n = 0; n <= 20; n++) {
              /* Down the right end, then up the left. */
              const side = n <= 10 ? 0 : 1;
              const angle = side ? Math.PI / 2 + ((n - 11) / 9) * Math.PI : -Math.PI / 2 + (n / 10) * Math.PI;
              round.push(`${(ends[side] + rad * Math.cos(angle)).toFixed(1)}px ${(mid + rad * Math.sin(angle)).toFixed(1)}px`);
            }
            island = `, ${round.join(", ")}, ${round[0]}, ${x1}px ${y1}px`;
          }
          clip = `polygon(evenodd, ${x0}px ${y1}px, ${x3}px ${y1}px, ${x3}px ${y2}px, ${x0}px ${y2}px, ${x0}px ${y1}px, ${x1}px ${y1}px, ${x1}px ${y2}px, ${x2}px ${y2}px, ${x2}px ${y1}px, ${x1}px ${y1}px${island})`;
          keep = `inset(-${SPILL}px ${Math.max(-SPILL, z - SPILL - r).toFixed(1)}px -${SPILL}px ${Math.max(-SPILL, l - a - SPILL).toFixed(1)}px)`;
        }
      }
      if (mark.style.clipPath !== clip) mark.style.clipPath = clip;
      if (paired && twins[i].style.clipPath !== keep) twins[i].style.clipPath = keep;
    }
  };

  const tick = (now: number) => {
    frame = 0;
    if (!row) return;
    /* A slow phone draws fewer frames, never a slower lens: a long frame is walked in sixtieths of a second. */
    const span = Math.min(0.25, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    const width = row.offsetWidth;
    /* Held, the lens chases the finger; let go, it settles on its tab. */
    if (aim && !aim.isConnected) aim = null;
    const chosen = held ? null : (aim ?? nearestTab(x));
    const to = held ? finger : chosen ? centreOf(chosen) : x;
    let firm = held || flying;
    for (let left = span; left > 1e-6; ) {
      const dt = Math.min(left, 1 / 60);
      left -= dt;
      /* A tap's flight ends once the lens is up and nearly there. */
      if (flying && (!aim || (Math.abs(x - to) < 12 && lift > 0.85))) flying = false;
      /* A tap flies as a drag does: the lens stays up and firm until it arrives. */
      firm = held || flying;
      /* Dragged, close behind the finger; let go, it overshoots its tab a little and settles. A press that has
         not moved may be a tap, and goes over more gently, so the eye can follow it. */
      const k = !firm ? 240 : travelled > 8 ? 520 : 100;
      const damp = !firm ? 0.62 : travelled > 8 ? 0.58 : 0.8;
      v += (-k * (x - to) - 2 * damp * Math.sqrt(k) * v) * dt;
      x += v * dt;
      /* It rises with a little bloom and settles back without one. */
      const lk = firm ? 320 : 260;
      lv += (-lk * (lift - (firm ? 1 : 0)) - 2 * (firm ? 0.55 : 0.9) * Math.sqrt(lk) * lv) * dt;
      lift = Math.max(0, lift + lv * dt);
      /* Small moves register too: speed counts on a curve that rises quickly at first. */
      const goal = Math.min(1, Math.sqrt(Math.abs(v) / 1100)) * Math.min(1, lift);
      sv += (-380 * (st - goal) - 2 * 0.28 * Math.sqrt(380) * sv) * dt;
      st = Math.max(-0.35, Math.min(1.2, st + sv * dt));
    }
    const dt = span;
    /* Past an end it meets resistance, squashes, and the bar stretches after it. */
    /* The first and last tabs are never past an end, even when the lens is wider than the room beside them. */
    const ends = tabs();
    const lo = Math.min(w / 2, ends.length ? centreOf(ends[0]) : w / 2);
    const hi = Math.max(width - w / 2, ends.length ? centreOf(ends[ends.length - 1]) : width - w / 2);
    const over = x < lo ? x - lo : x > hi ? x - hi : 0;
    const at = over ? (over < 0 ? lo : hi) + over * 0.35 : x;
    const up = Math.min(1, lift);
    const pull = Math.min(1, Math.abs(over) / 120) * up;
    const fast = Math.max(0, Math.min(1, st));
    /* Still, it is the flat highlight's size; lifted, the lens's. */
    const kx = restW / w + (1 - restW / w) * lift;
    const ky = restH / h + (1 - restH / h) * lift;
    /* st past zero is the wobble after a stop: narrower and taller for a moment. */
    const sx = kx * (1 + 0.42 * st) * (1 - 0.22 * pull);
    const sy = ky * (1 / Math.sqrt(1 + 0.42 * st)) * (1 + 0.12 * pull);
    /* The copy is the real tabs' own size, so a mark half under the lens lines up with its other half. */
    const mag = 1;
    if (shown) {
      /* A new screen: the last one must not stay inside the lens. Empty until the bar has copied the new page. */
      const page = pageCopy();
      if (page !== pageWas && pageBox) {
        pageWas = page;
        pageBox.replaceChildren(...(page ? [page.cloneNode(true)] : []));
        ground?.reset(null);
        inked = "";
      }
      drop.style.opacity = `${Math.min(1, lift * 6).toFixed(3)}`;
      const flat = pillEl();
      if (flat) flat.style.opacity = `${(1 - Math.min(1, lift * 6)).toFixed(3)}`;
      /* Placed, not translated: Safari draws a filter's picture by the page and would miss a moved lens. */
      drop.style.left = `${(at - w / 2).toFixed(2)}px`;
      drop.style.top = `${(cy - h / 2).toFixed(2)}px`;
      drop.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      /* The copy inside stays put against the bar, magnified about the lens's centre. */
      inside.style.transformOrigin = `${at.toFixed(2)}px ${cy.toFixed(2)}px`;
      inside.style.transform = `translate(${(w / 2 + ROOM - at).toFixed(2)}px, ${(h / 2 + ROOM - cy).toFixed(2)}px) scale(${(mag / sx).toFixed(4)}, ${(mag / sy).toFixed(4)})`;
      /* The marks over the glass undo the lens's stretch exactly, about the same point. */
      marksLayer.style.transformOrigin = `${at.toFixed(2)}px ${cy.toFixed(2)}px`;
      marksLayer.style.transform = `translate(${(w / 2 - at).toFixed(2)}px, ${(h / 2 - cy).toFixed(2)}px) scale(${(1 / sx).toFixed(4)}, ${(1 / sy).toFixed(4)})`;
      /* The rainbow: wider while the lens moves, gone as it settles back. */
      const began = performance.now();
      paintRainbow(at, sx, sy, mag, SPREAD * (0.75 + 0.5 * fast), up);
      weigh(performance.now() - began);
      ground?.warm(2);
      row.style.translate = over ? `${(over * 0.06).toFixed(2)}px 0` : "";
      row.style.scale = over ? `${(1 + 0.03 * pull).toFixed(4)} ${(1 - 0.015 * pull).toFixed(4)}` : "";
      /* The real tabs give way only once the lens is clear enough to show its own. */
      if (lift > 0.2) uncover(at - (w * sx) / 2, at + (w * sx) / 2, sy);
      else uncover(0, 0);
      /* The light under the finger gives way with them: it lies over the lens and would wash out its marks. */
      drop.toggleAttribute("data-up", lift > 0.2);
    }
    /* The light catches the edge over the lens while it is out. */
    glow += ((shown ? (0.35 + 0.5 * fast) * up : 0) - glow) * Math.min(1, dt * 12);
    if (rim && img && ctx) {
      const key = `${Math.round(at)}:${glow.toFixed(2)}`;
      if (key !== painted) {
        painted = key;
        paintLight(ctx, img, rim, at, glow);
      }
    }
    const settled = Math.abs(x - to) < 0.5 && Math.abs(v) < 4 && lift < 0.01 && Math.abs(lv) < 0.05 && Math.abs(st) < 0.005 && Math.abs(sv) < 0.05;
    if (shown && !firm && settled) put(false);
    if (firm || shown || glow > 0.01 || !settled) frame = requestAnimationFrame(tick);
    else last = 0;
  };
  const wake = () => {
    frame ||= requestAnimationFrame(tick);
  };

  /* Out, or back into the flat highlight. */
  const put = (on: boolean) => {
    shown = on;
    drop.toggleAttribute("data-on", on);
    if (!on) drop.removeAttribute("data-up");
    if (!on && row) {
      aim = null;
      flying = false;
      drop.style.opacity = "";
      const flat = pillEl();
      if (flat) flat.style.opacity = "";
      lift = lv = st = sv = 0;
      row.style.translate = "";
      row.style.scale = "";
      uncover(0, 0);
    }
  };

  const along = (e: PointerEvent) => e.clientX - rowBox().left;
  const down = (e: PointerEvent) => {
    /* A new press: a click that follows is its own, never the last one's echo. */
    picked = -1e9;
    if (still.matches || !row || !(e.target as Element).closest?.(".lg-tab")) return;
    const pill = pillEl()?.getBoundingClientRect();
    if (!pill?.width) return;
    held = true;
    finger = along(e);
    from = finger;
    travelled = 0;
    /* It rises from the flat highlight to the lens: a quarter taller than
       the bar, centred on it, and half as wide again as it is tall. */
    restW = pill.width;
    restH = pill.height;
    h = row.clientHeight * 1.17;
    w = Math.max(pill.width * 1.12, h * 1.45);
    cy = row.clientHeight / 2;
    Object.assign(drop.style, { width: `${w}px`, height: `${h}px` });
    /* It rises from where the highlight is, then goes to the finger. */
    if (!shown) {
      x = pill.left + pill.width / 2 - rowBox().left;
      v = 0;
      home = nearestTab(x);
    }
    aim = null;
    flying = false;
    /* Each press learns its page afresh, and those first paints are not held against the phone. */
    paints = spent = 0;
    fill();
    put(true);
    /* At once, so the pressed tab never starts to shrink under the lens. */
    uncover(0, 0);
    wake();
  };
  const move = (e: PointerEvent) => {
    if (!held) return;
    finger = along(e);
    travelled = Math.max(travelled, Math.abs(finger - from));
    wake();
  };
  const up = (e: PointerEvent) => {
    if (!held) return;
    held = false;
    if (e.type === "pointerup") {
      const tab = nearestTab(along(e));
      /* A tap flies the lens to its tab; a tap on the tab it rose from only settles. A drag lands where it is. */
      if (travelled <= 8 && tab) {
        aim = tab;
        flying = tab !== home;
      }
      /* The lens gives the click itself, at once: the phone gives none after a long press, and a late one is dropped. */
      choose(tab);
    }
    wake();
  };
  /* The lens's own click on a tab, and when it gave it: a click of the phone's that follows is the same press. */
  let picked = -1e9;
  const choose = (tab: HTMLElement | null) => {
    if (!tab) return;
    picked = performance.now();
    tab.click();
  };
  /* A long press asks for a menu, and on Android the finger is then taken from the page: the bar has none to give. */
  const menu = (e: Event) => {
    if (held || shown) e.preventDefault();
  };
  const clicked = (e: MouseEvent) => {
    if (!e.isTrusted) return;
    if (performance.now() - picked < 500) {
      e.stopPropagation();
      e.preventDefault();
    }
  };
  row?.addEventListener("pointerdown", down, { passive: true });
  row?.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("pointerup", up, { passive: true });
  window.addEventListener("pointercancel", up, { passive: true });
  row?.addEventListener("click", clicked, true);
  row?.addEventListener("contextmenu", menu);
  row?.setAttribute("data-lg-lens", "");

  return {
    shape(next: Rim, cw: number, ch: number) {
      if (!ctx) return;
      canvas.width = cw;
      canvas.height = ch;
      rim = next;
      img = ctx.createImageData(cw, ch);
      painted = "";
      wake();
    },
    stop() {
      cancelAnimationFrame(frame);
      put(false);
      drop.remove();
      defs.remove();
      row?.removeAttribute("data-lg-lens");
      row?.removeEventListener("pointerdown", down);
      row?.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      row?.removeEventListener("click", clicked, true);
      row?.removeEventListener("contextmenu", menu);
    },
  };
}
