/*! liquid-glass | MIT | (c) George King | https://github.com/gking09/liquid-glass */

// src/frameRate.ts
function atHalfRate(gaps) {
  const kept = gaps.filter((gap) => gap > 0 && gap < 100);
  if (kept.length < 8) return null;
  return Math.min(...kept) > 25;
}

// src/lens.ts
var RIM = 24;
var BEND = 22;
var SPLIT = 0.55;
var FROST = 6;
var NS = "http://www.w3.org/2000/svg";
var REACH = 480;
var SKIP = /* @__PURE__ */ new Set(["IFRAME", "VIDEO", "AUDIO", "SCRIPT", "STYLE"]);
function cssNumber(el, name, fallback) {
  const n = parseFloat(getComputedStyle(el).getPropertyValue(name));
  return Number.isFinite(n) ? n : fallback;
}
var LIGHT = { x: -0.5, y: -0.866 };
var GLINT = 40;
function bevelMaps(w, h, rimDepth = RIM, pad = 0, fine = 1, steep = 2) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil((w + 2 * pad) * fine);
  canvas.height = Math.ceil((h + 2 * pad) * fine);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(canvas.width, canvas.height);
  const soft = ctx.createImageData(canvas.width, canvas.height);
  const band = ctx.createImageData(canvas.width, canvas.height);
  const rim = { x: [], ny: [], key: [], edge: [], deep: [], at: [] };
  const r = h / 2;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const px = (x + 0.5) / fine - pad;
      const py = (y + 0.5) / fine - pad;
      const cx = Math.min(Math.max(px, r), w - r);
      const dx = px - cx;
      const dy = py - r;
      const len = Math.hypot(dx, dy) || 1;
      const depth = r - len;
      const t = depth < 0 ? 1 : Math.max(0, 1 - depth / rimDepth);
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
      band.data[i] = band.data[i + 1] = band.data[i + 2] = 255;
      band.data[i + 3] = Math.round(255 * (1 - eased));
      if (depth < 0 || depth > 12) continue;
      const facing = dx / len * LIGHT.x + dy / len * LIGHT.y;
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
      x: Float32Array.from(rim.x),
      ny: Float32Array.from(rim.ny),
      key: Float32Array.from(rim.key),
      edge: Float32Array.from(rim.edge),
      deep: Float32Array.from(rim.deep),
      at: Uint32Array.from(rim.at)
    }
  };
}
function paintLight(ctx, img, rim, glint, strength) {
  const d = img.data;
  d.fill(0);
  for (let k = 0; k < rim.at.length; k++) {
    const off = rim.x[k] - glint;
    const near = Math.exp(-(off * off) / (2 * GLINT * GLINT)) * strength;
    const top = rim.ny[k] < 0 ? 1 : 0.55;
    const edge = rim.edge[k];
    const a = Math.min(1, edge * rim.key[k] + near * top * (0.75 * edge + 0.2 * rim.deep[k]));
    if (a <= 4e-3) continue;
    const i = rim.at[k];
    d[i] = d[i + 1] = d[i + 2] = 255;
    d[i + 3] = 255 * a;
  }
  ctx.putImageData(img, 0, 0);
}
function bevelFilter(id, { map, ring }, bend = BEND, split = SPLIT, place = "", ground = "#ffffff") {
  const pass = (scale, keep, name) => `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="${name}d"/><feFlood flood-color="${ground}" result="${name}g"/><feComposite in="${name}d" in2="${name}g" operator="over" result="${name}o"/><feColorMatrix in="${name}o" type="matrix" values="${keep} 0 0 0 1 0" result="${name}"/>`;
  return (
    /* Sized to the element: Safari places a userSpaceOnUse region by the page, not the element. */
    `<filter id="${id}" x="0" y="0" width="1" height="1" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${map}"${place} preserveAspectRatio="none" result="map"/>` + pass(bend * 2 * (1 + split), "1 0 0 0 0 0 0 0 0 0 0 0 0 0 0", "r") + pass(bend * 2, "0 0 0 0 0 0 1 0 0 0 0 0 0 0 0", "g") + pass(bend * 2 * (1 - split), "0 0 0 0 0 0 0 0 0 0 0 0 1 0 0", "b") + /* Screen adds the three colours back; Safari does not run an arithmetic composite here. */
    `<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen" result="lens"/><feImage href="${ring}"${place} preserveAspectRatio="none" result="thin"/><feComposite in="lens" in2="thin" operator="in"/></filter>`
  );
}
function anonymous(el) {
  el.removeAttribute("id");
  el.removeAttribute("name");
}
function copyNear(el, near, twins) {
  const copy = el.cloneNode(false);
  anonymous(copy);
  twins.set(el, copy);
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      copy.append(node.cloneNode());
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const kid = node;
    if (SKIP.has(kid.tagName) || kid.hasAttribute("data-liquid-glass")) continue;
    if (kid instanceof SVGElement) {
      const art = kid.cloneNode(true);
      anonymous(art);
      art.querySelectorAll("[id]").forEach(anonymous);
      copy.append(art);
      continue;
    }
    const box = kid.getBoundingClientRect();
    const look = getComputedStyle(kid);
    if (look.display === "none" || look.position === "fixed") continue;
    if ((box.width || box.height) && !near(box)) {
      const room = kid.cloneNode(false);
      anonymous(room);
      Object.assign(room.style, {
        boxSizing: "border-box",
        width: `${box.width}px`,
        height: `${box.height}px`,
        minWidth: `${box.width}px`,
        minHeight: `${box.height}px`,
        flex: "none",
        visibility: "hidden",
        contain: "strict"
      });
      copy.append(room);
      continue;
    }
    const twin = copyNear(kid, near, twins);
    if (look.position === "sticky") Object.assign(twin.style, { position: "relative", inset: "auto" });
    copy.append(twin);
  }
  return copy;
}
function pageOf(host) {
  const bar = host.closest("[data-liquid-glass]");
  const picked = bar?.dataset.glassPage;
  return (picked ? document.querySelector(picked) : null) ?? document.querySelector("main") ?? document.body;
}
var HANDED_DOWN = ["color", "font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing", "word-spacing", "text-transform", "text-align", "direction"];
var TIMED = 12;
var ASK_EVERY = 4e3;
function glassLens(host) {
  rimFine = cssNumber(host, "--lg-rainbow", 1) ? FINE : 0;
  if (window.matchMedia("(prefers-contrast: more), (prefers-reduced-transparency: reduce)").matches) return () => {
  };
  const bar = host.closest("[data-liquid-glass]") ?? host;
  let stop = null;
  let asking = false;
  let asked = -ASK_EVERY;
  let gone = false;
  let again = 0;
  let plain = false;
  const ask = () => {
    if (gone || asking || document.hidden || performance.now() - asked < ASK_EVERY) return;
    asking = true;
    const times = [];
    const count = (now) => {
      if (gone) return;
      times.push(now);
      if (times.length <= TIMED) return void requestAnimationFrame(count);
      asking = false;
      asked = performance.now();
      const half = document.hidden ? null : atHalfRate(times.slice(1).map((t, i) => t - times[i]));
      if (half !== null) plain = half;
      if (plain && stop) {
        stop();
        stop = null;
      } else if (!plain && !stop) stop = fullGlass(host);
      if (half && !again) again = window.setTimeout(() => (asked = -ASK_EVERY, ask()), ASK_EVERY);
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
function fullGlass(host) {
  const [bevel, band, swell] = ["lg-bevel", "lg-band", "lg-swell"].map((name) => {
    const el = document.createElement("div");
    el.className = name;
    return el;
  });
  band.append(swell);
  bevel.append(band);
  const shine = document.createElement("canvas");
  shine.className = "lg-shine";
  host.append(bevel, shine);
  const tint = document.createElement("span");
  tint.className = "lg-tint";
  bevel.after(tint);
  let tintCopy = null;
  const bend = cssNumber(host, "--lg-bend", BEND);
  const frost = cssNumber(host, "--lg-blur", FROST);
  const light = lightUp(host, shine, () => copy);
  const defs = document.createElementNS(NS, "svg");
  defs.setAttribute("aria-hidden", "true");
  Object.assign(defs.style, { position: "absolute", width: "0", height: "0", overflow: "hidden" });
  document.body.append(defs);
  const filterId = `lg-bevel-${Math.random().toString(36).slice(2, 8)}`;
  let shaped = "";
  let page = null;
  let copy = null;
  let twins = /* @__PURE__ */ new Map();
  let stood = /* @__PURE__ */ new Map();
  const moved = /* @__PURE__ */ new Set();
  let frame = 0;
  let later = 0;
  let waiting = 0;
  let screen = "";
  const build = () => {
    window.clearTimeout(later);
    waiting = 0;
    screen = location.hash;
    page = pageOf(host);
    twins = /* @__PURE__ */ new Map();
    stood = /* @__PURE__ */ new Map();
    moved.clear();
    copy = null;
    if (!page) return swell.replaceChildren();
    const bar = host.getBoundingClientRect();
    const whole = page.getBoundingClientRect();
    const near = (box) => box.bottom > bar.top - REACH && box.top < bar.bottom + REACH && box.right > bar.left - RIM && box.left < bar.right + RIM;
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
      void Promise.all([maps.map, maps.ring].map((src) => {
        const img = new Image();
        img.src = src;
        return img.decode();
      })).catch(() => void 0).then(() => {
        if (shaped !== size) return;
        defs.innerHTML = bevelFilter(filterId, maps, bend, SPLIT, "", flood);
        requestAnimationFrame(() => {
          if (shaped === size) swell.style.filter = `url(#${filterId}) blur(${frost}px)`;
        });
      });
    }
    swell.replaceChildren(copy);
    if (host.getAttribute("data-liquid-tint") !== "off") tintCopy = copy.cloneNode(true);
    const veil = document.createElement("div");
    veil.className = "lg-veil";
    if (tintCopy) veil.append(tintCopy);
    tint.replaceChildren(...tintCopy ? [veil] : []);
    for (const [from, to] of twins) {
      if (from.scrollTop || from.scrollLeft) to.scrollTo(from.scrollLeft, from.scrollTop);
    }
    place();
  };
  const place = () => {
    frame = 0;
    if (!page || !copy) return;
    for (const from2 of moved) twins.get(from2)?.scrollTo(from2.scrollLeft, from2.scrollTop);
    moved.clear();
    const from = host.getBoundingClientRect();
    const to = page.getBoundingClientRect();
    copy.style.transform = `translate(${to.left - from.left}px, ${to.top - from.top}px)`;
    if (tintCopy) tintCopy.style.transform = copy.style.transform;
  };
  const rebuild = () => {
    waiting || (waiting = Date.now());
    window.clearTimeout(later);
    later = window.setTimeout(build, Math.max(0, Math.min(200, waiting + 1e3 - Date.now())));
  };
  const scrolled = (e) => {
    const el = e.target instanceof Element ? e.target : document.scrollingElement;
    if (!el || host.contains(el)) return;
    const at = el.scrollTop + el.scrollLeft;
    const from = stood.get(el);
    if (from === void 0) stood.set(el, at);
    else if (Math.abs(at - from) > REACH * 0.7) return build();
    if (twins.has(el)) moved.add(el);
    frame || (frame = requestAnimationFrame(place));
  };
  const root = document.body;
  const changes = new MutationObserver((list) => {
    if (!list.some((m) => !m.target.closest?.("[data-liquid-glass]"))) return;
    if (location.hash !== screen) {
      swell.replaceChildren();
      tint.replaceChildren();
      copy = tintCopy = null;
    }
    rebuild();
  });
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
function within(s, x, y) {
  if (x < s.l || x >= s.r || y < s.t || y >= s.b) return false;
  if (!s.round) return true;
  const dx = Math.max(s.l + s.round - x, x - (s.r - s.round), 0);
  const dy = Math.max(s.t + s.round - y, y - (s.b - s.round), 0);
  return dx * dx + dy * dy <= s.round * s.round;
}
function shapeOf(box, look) {
  const raw = look.borderTopLeftRadius;
  const n = parseFloat(raw) || 0;
  const round = Math.min(raw.includes("%") ? n / 100 * Math.min(box.width, box.height) : n, box.width / 2, box.height / 2);
  return { l: box.left, t: box.top, r: box.right, b: box.bottom, round };
}
var COLOUR = /rgba?\([^)]*\)|color\(srgb[^)]*\)/g;
function colour(text) {
  const n = text.slice(text.indexOf("(") + 1).replace("srgb", "").split(/[\s,/]+/).filter(Boolean).map(parseFloat);
  if (n.length < 3 || n.slice(0, 3).some(Number.isNaN)) return null;
  const k = text.startsWith("color(") ? 255 : 1;
  return [n[0] * k, n[1] * k, n[2] * k, Number.isNaN(n[3] ?? 1) ? 1 : n[3] ?? 1];
}
function layersOf(text) {
  const out = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && !depth) {
      out.push(text.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(text.slice(from).trim());
  return out;
}
function pixelsOf(img) {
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
var pictures = /* @__PURE__ */ new Map();
function stopsOf(text) {
  const stops = [];
  const where = [];
  for (const m of text.matchAll(COLOUR)) {
    const c = colour(m[0]);
    if (!c) continue;
    stops.push(c);
    const pc = /^\s*(-?[\d.]+)%/.exec(text.slice((m.index ?? 0) + m[0].length));
    where.push(pc ? parseFloat(pc[1]) / 100 : NaN);
  }
  if (where.length && Number.isNaN(where[0])) where[0] = 0;
  if (where.length && Number.isNaN(where[where.length - 1])) where[where.length - 1] = 1;
  for (let i = 1; i < where.length; i++) {
    if (!Number.isNaN(where[i])) continue;
    let j = i;
    while (Number.isNaN(where[j])) j++;
    for (let k = i; k < j; k++) where[k] = where[i - 1] + (where[j] - where[i - 1]) * (k - i + 1) / (j - i + 1);
  }
  return { stops, where };
}
function along(stops, where, t, out) {
  let i = 0;
  while (i < stops.length - 2 && t > where[i + 1]) i++;
  const a = stops[i];
  const b = stops[Math.min(stops.length - 1, i + 1)];
  const span = where[Math.min(where.length - 1, i + 1)] - where[i];
  const f = span > 0 ? Math.min(1, Math.max(0, (t - where[i]) / span)) : t > where[i] ? 1 : 0;
  const al = a[3] + (b[3] - a[3]) * f;
  const wa = a[3] * (1 - f);
  const wb = b[3] * f;
  const sum = wa + wb || 1;
  out[0] = (a[0] * wa + b[0] * wb) / sum;
  out[1] = (a[1] * wa + b[1] * wb) / sum;
  out[2] = (a[2] * wa + b[2] * wb) / sum;
  out[3] = al;
}
var GRID = 2;
var FAR = 80;
var COARSE = 8;
function groundBehind(row) {
  let cols = 0;
  let rows = 0;
  let left = 0;
  let top = 0;
  let W = 0;
  let H = 0;
  let data = new Float32Array(0);
  let known = new Uint8Array(0);
  let seen = /* @__PURE__ */ new Map();
  let bar = [255, 255, 255, 1];
  const tmp = [0, 0, 0, 0];
  const paintOf = (el) => {
    const had = seen.get(el);
    if (had) return had;
    const look = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    const paint = { skip: !!el.closest("[data-liquid-glass]") || look.visibility === "hidden", bg: colour(look.backgroundColor) ?? [0, 0, 0, 0], layers: [], box, shape: shapeOf(box, look), clips: [] };
    seen.set(el, paint);
    if (paint.skip) return paint;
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
            pictures.set(src, null);
            const img = new Image();
            img.onload = () => {
              pictures.set(src, pixelsOf(img));
              stale = true;
            };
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
          if (deg) {
            const a = parseFloat(deg[1]) * Math.PI / 180;
            dx = Math.sin(a);
            dy = -Math.cos(a);
          } else if (to) {
            dx = to[1].includes("right") ? 1 : to[1].includes("left") ? -1 : 0;
            dy = to[1].includes("bottom") ? 1 : to[1].includes("top") ? -1 : 0;
          }
          paint.layers.push({ kind: "line", stops, where, dx, dy });
        } else if (text.startsWith("radial-gradient")) paint.layers.push({ kind: "round", stops, where });
      });
    }
    return paint;
  };
  const layerAt = (l, box, vx, vy) => {
    const u = vx - box.left;
    const v = vy - box.top;
    if (l.kind === "pic") {
      const kx = box.width / l.px.w;
      const ky = box.height / l.px.h;
      const sx = l.fit === "fill" ? kx : l.fit === "contain" || l.fit === "scale-down" ? Math.min(kx, ky) : Math.max(kx, ky);
      const sy = l.fit === "fill" ? ky : sx;
      const ix = Math.floor((u - (box.width - l.px.w * sx) * l.at[0] / 100) / sx);
      const iy = Math.floor((v - (box.height - l.px.h * sy) * l.at[1] / 100) / sy);
      if (ix < 0 || iy < 0 || ix >= l.px.w || iy >= l.px.h) return false;
      const i = (iy * l.px.w + ix) * 4;
      tmp[0] = l.px.d[i];
      tmp[1] = l.px.d[i + 1];
      tmp[2] = l.px.d[i + 2];
      tmp[3] = l.px.d[i + 3] / 255;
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
  let piles = [];
  let pileCols = 0;
  let kinds = /* @__PURE__ */ new Map();
  let ids = /* @__PURE__ */ new Map();
  const pileAt = (cx, cy) => {
    const k = cy * pileCols + cx;
    let pile = piles[k];
    if (pile) return pile;
    pile = [];
    let key = "";
    for (const el of document.elementsFromPoint(left + cx * COARSE - FAR, top + cy * COARSE - FAR)) {
      const p = paintOf(el);
      if (p.skip || !p.layers.length && p.bg[3] <= 0) continue;
      let id = ids.get(p);
      if (id === void 0) {
        id = ids.size;
        ids.set(p, id);
      }
      key += id + ",";
      pile.push(p);
    }
    const same = kinds.get(key);
    if (same) pile = same;
    else kinds.set(key, pile);
    piles[k] = pile;
    return pile;
  };
  const has = (p, vx, vy) => {
    if (!within(p.shape, vx, vy)) return false;
    for (const c of p.clips) if (!within(c, vx, vy)) return false;
    return true;
  };
  const pick = (vx, vy) => {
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
      if (count > most) {
        most = count;
        best = pile;
      }
    }
    return best;
  };
  const askSoft = (x, y, i) => {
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
          r += a * tmp[0];
          g += a * tmp[1];
          b += a * tmp[2];
          rest -= a;
        }
        if (p.bg[3] > 0) {
          const a = rest * p.bg[3];
          r += a * p.bg[0];
          g += a * p.bg[1];
          b += a * p.bg[2];
          rest -= a;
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
  let lo = 0;
  let hi = -1;
  let near = 0;
  let warmed = false;
  const forget = () => {
    lo = 0;
    hi = -1;
    warmed = false;
    known.fill(0);
    seen = /* @__PURE__ */ new Map();
    piles = [];
    kinds = /* @__PURE__ */ new Map();
    ids = /* @__PURE__ */ new Map();
  };
  return {
    /** Forget everything: the page may have changed since the last press. */
    reset(ground) {
      const box = row.getBoundingClientRect();
      left = box.left;
      top = box.top;
      W = row.offsetWidth;
      H = row.offsetHeight;
      cols = Math.ceil((W + 2 * FAR) / GRID) + 1;
      rows = Math.ceil((H + 2 * FAR) / GRID) + 1;
      pileCols = Math.ceil((W + 2 * FAR) / COARSE) + 3;
      if (data.length !== cols * rows * 3) {
        data = new Float32Array(cols * rows * 3);
        known = new Uint8Array(cols * rows);
      }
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
    warm(ms) {
      if (warmed || hi < lo) return;
      const until = performance.now() + ms;
      for (let d = 0; d < cols; d++) {
        for (const ix of [near - d, near + 1 + d]) {
          if (ix < 0 || ix >= cols) continue;
          for (let iy = lo; iy <= hi; iy++) {
            const k = iy * cols + ix;
            if (!known[k]) {
              known[k] = 1;
              askSoft(left + ix * GRID - FAR, top + iy * GRID - FAR, k * 3);
            }
          }
        }
        if (performance.now() > until) return;
      }
      warmed = true;
    },
    /** The colour at a point given from the bar's corner, into `out` at `o`: the bar's own ground over it, the page round it. */
    at(x, y, out, o) {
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
        if (hi < lo) {
          lo = iy;
          hi = iy + 1;
        } else if (iy < lo) {
          lo = iy;
          warmed = false;
        } else if (iy + 1 > hi) {
          hi = iy + 1;
          warmed = false;
        }
        if (!known[k]) {
          known[k] = 1;
          askSoft(left + ix * GRID - FAR, top + iy * GRID - FAR, k * 3);
        }
        if (!known[k + 1]) {
          known[k + 1] = 1;
          askSoft(left + (ix + 1) * GRID - FAR, top + iy * GRID - FAR, (k + 1) * 3);
        }
        if (!known[k + cols]) {
          known[k + cols] = 1;
          askSoft(left + ix * GRID - FAR, top + (iy + 1) * GRID - FAR, (k + cols) * 3);
        }
        if (!known[k + cols + 1]) {
          known[k + cols + 1] = 1;
          askSoft(left + (ix + 1) * GRID - FAR, top + (iy + 1) * GRID - FAR, (k + cols + 1) * 3);
        }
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
    }
  };
}
var SPECTRUM = (() => {
  const hues = [[1, 0, 0], [1, 0.5, 0], [1, 1, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1], [0.5, 0, 1]];
  const sum = [0, 1, 2].map((c) => hues.reduce((n, h) => n + h[c], 0));
  return Float32Array.from(hues.flatMap((h) => h.map((v, c) => v / sum[c])));
})();
var SPREAD = 0.45;
var BETWEEN = [1, 2, 3, 4, 5];
var LIP = 3.5;
var SLIVER = 2.5;
var LOOK_IN = 11;
var LIP_SPLIT = 2.2;
var RICH = 1.35;
var END_SPLIT = 2.6;
var END_RICH = 0.5;
var VEIL = 0.5;
var VEIL_WHOLE = 0.4;
var LENS_WASH = 0.4;
var FINE = 2;
var rimFine = FINE;
var ROOM = 48;
var SPILL = 16;
var JOIN = 2;
var RIM_SHARE = 0.28;
var STEEP = 3.5;
var LOOK_OUT = 14;
function lightUp(host, canvas, pageCopy) {
  const row = host.parentElement;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const ctx = canvas.getContext("2d");
  let rim = null;
  let img = null;
  const drop = document.createElement("span");
  drop.className = "lg-drop";
  drop.setAttribute("aria-hidden", "true");
  drop.inert = true;
  const bend = document.createElement("span");
  bend.className = "lg-drop-bend";
  const inside = document.createElement("span");
  inside.className = "lg-drop-in";
  bend.append(inside);
  const rainbow = document.createElement("canvas");
  rainbow.className = "lg-drop-rainbow";
  const ink = rainbow.getContext("2d");
  const ground = row ? groundBehind(row) : null;
  let dots = null;
  let sheet = null;
  let inked = "";
  const light7 = new Float32Array(21);
  const shown3 = new Float32Array(3);
  const marksLayer = document.createElement("span");
  marksLayer.className = "lg-drop-marks";
  drop.append(bend, rainbow, marksLayer);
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
  let aim = null;
  let flying = false;
  let home = null;
  let x = 0;
  let v = 0;
  let w = 0;
  let h = 0;
  let cy = 0;
  let glow = 0;
  let lift = 0;
  let lv = 0;
  let st = 0;
  let sv = 0;
  let restW = 0;
  let restH = 0;
  let frame = 0;
  let last = 0;
  let painted = "";
  let twins = [];
  let pageBox = null;
  let pageWas = null;
  const pillEl = () => row?.querySelector(".lg-pill") ?? null;
  const marks = () => [...row?.querySelectorAll(".lg-mark") ?? []].filter((el) => !drop.contains(el));
  const tabs = () => [...row?.querySelectorAll(".lg-tab") ?? []].filter((el) => !drop.contains(el));
  const rowBox = () => row?.getBoundingClientRect() ?? new DOMRect();
  const centreOf = (el) => {
    const r = el.getBoundingClientRect();
    return r.left + r.width / 2 - rowBox().left;
  };
  const nearestTab = (at) => tabs().reduce((best, t) => !best || Math.abs(centreOf(t) - at) < Math.abs(centreOf(best) - at) ? t : best, null);
  const fill = () => {
    if (!row) return;
    const W = row.offsetWidth;
    const H = row.offsetHeight;
    const around = document.createElement("span");
    around.className = "lg-drop-page";
    const page = pageCopy();
    if (page) around.append(page.cloneNode(true));
    pageBox = around;
    pageWas = page;
    Object.assign(around.style, { width: `${W}px`, height: `${H}px` });
    const copy = row.cloneNode(true);
    copy.querySelectorAll(".lg-lens, .lg-pill, .lg-drop").forEach((el) => el.remove());
    copy.querySelectorAll("[id]").forEach(anonymous);
    copy.removeAttribute("data-liquid-glass");
    Object.assign(copy.style, { position: "absolute", left: "0", top: "0", width: `${row.offsetWidth}px`, height: `${row.offsetHeight}px`, background: `color-mix(in srgb, var(--lg-ground) ${LENS_WASH * 100}%, transparent)`, borderRadius: "999px", boxShadow: "none", backdropFilter: "none", webkitBackdropFilter: "none", pointerEvents: "none", translate: "none", scale: "none" });
    inside.replaceChildren(around, copy);
    copy.querySelectorAll(".lg-mark").forEach((el) => {
      el.style.visibility = "hidden";
    });
    const plain = row.cloneNode(true);
    plain.querySelectorAll(".lg-lens, .lg-pill, .lg-drop").forEach((el) => el.remove());
    plain.querySelectorAll("[id]").forEach(anonymous);
    plain.removeAttribute("data-liquid-glass");
    Object.assign(plain.style, { position: "absolute", left: "0", top: "0", width: `${W}px`, height: `${H}px`, background: "none", borderColor: "transparent", boxShadow: "none", backdropFilter: "none", webkitBackdropFilter: "none", pointerEvents: "none", translate: "none", scale: "none" });
    Object.assign(marksLayer.style, { width: `${W}px`, height: `${H}px` });
    marksLayer.replaceChildren(plain);
    twins = [...plain.querySelectorAll(".lg-mark")];
    plain.querySelectorAll("[data-badge]").forEach((el) => {
      el.style.visibility = "hidden";
    });
    ground?.reset(colour(getComputedStyle(copy).backgroundColor));
    copy.style.background = "none";
    inked = "";
    const size = `${Math.round(w)}x${Math.round(h)}`;
    if (size !== dropSize) {
      dropSize = size;
      const maps = bevelMaps(w, h, h * RIM_SHARE, ROOM, Math.min(3, Math.ceil(window.devicePixelRatio || 1)), STEEP);
      shapeRainbow();
      Object.assign(bend.style, { left: `${-ROOM}px`, top: `${-ROOM}px`, width: `${w + 2 * ROOM}px`, height: `${h + 2 * ROOM}px`, filter: "" });
      if (maps) {
        const img2 = new Image();
        img2.src = maps.map;
        void img2.decode().catch(() => void 0).then(() => {
          if (dropSize !== size) return;
          defs.innerHTML = `<filter id="${filterId}" x="0" y="0" width="1" height="1" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${maps.map}" x="${-ROOM}" y="${-ROOM}" width="${Math.ceil(w + 2 * ROOM)}" height="${Math.ceil(h + 2 * ROOM)}" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="${-2 * LOOK_OUT}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
          requestAnimationFrame(() => {
            if (dropSize === size) bend.style.filter = `url(#${filterId})`;
          });
        });
      }
    }
  };
  const shapeRainbow = () => {
    if (!rimFine) return;
    rainbow.width = Math.ceil(w * rimFine);
    rainbow.height = Math.ceil(h * rimFine);
    sheet = ink?.createImageData(rainbow.width, rainbow.height) ?? null;
    const list = [[], [], [], [], [], [], [], [], [], []];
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
        if (len > r || pull < 0.02 && r - len > SLIVER + LIP) continue;
        list[0].push((j * rainbow.width + i) * 4);
        list[1].push(px - w / 2);
        list[2].push(py - h / 2);
        const out = pull * LOOK_OUT;
        list[3].push(dx / len * out);
        list[4].push(dy / len * out);
        const u = Math.min(1, Math.max(0, r - len - SLIVER) / LIP);
        const lip = -LOOK_IN + (out + LOOK_IN) * u * u * (3 - 2 * u);
        list[5].push(dx / len * lip);
        list[6].push(dy / len * lip);
        const v2 = Math.max(0, (u - 0.55) / 0.45);
        list[7].push((-LIP_SPLIT + (1 + LIP_SPLIT) * v2 * v2 * (3 - 2 * v2)) * (1 + END_SPLIT * Math.abs(dx / len)) * (dx > 0 ? 1 - 2 * Math.min(1, dx / len * 4) : 1));
        const e = Math.min(1, Math.max(0, 1 - (r - len) / (h * RIM_SHARE * VEIL)) / (1 - VEIL_WHOLE));
        const up2 = Math.min(1, Math.abs(dy / len) * 1.6);
        const whole = Math.min(1, t / 0.4);
        list[8].push(Math.max(e * e * (3 - 2 * e), up2 * up2 * (3 - 2 * up2) * whole * whole * (3 - 2 * whole)));
        const end = Math.min(1, Math.abs(dx / len) * 2.5);
        list[9].push(1 - end * end * (3 - 2 * end));
      }
    }
    dots = {
      at: Uint32Array.from(list[0]),
      x: Float32Array.from(list[1]),
      y: Float32Array.from(list[2]),
      nx: Float32Array.from(list[3]),
      ny: Float32Array.from(list[4]),
      lx: Float32Array.from(list[5]),
      ly: Float32Array.from(list[6]),
      turn: Float32Array.from(list[7]),
      veil: Float32Array.from(list[8]),
      warm: Float32Array.from(list[9])
    };
    inked = "";
  };
  const paintRainbow = (at, sx, sy, mag, spread, strength) => {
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
      const sx0 = at + dots.x[k] * kx + bx;
      const sy0 = cy + dots.y[k] * ky + by;
      ground.at(sx0, sy0, shown3, 0);
      const x0 = at + (dots.x[k] + dots.lx[k]) * kx;
      const y0 = cy + (dots.y[k] + dots.ly[k]) * ky;
      const fx = bx * spread * dots.turn[k];
      const fy = by * spread * dots.turn[k];
      ground.at(x0 + fx, y0 + fy, c, 0);
      const warm = dots.warm[k];
      const far = -1 + 2 / 3 * warm;
      ground.at(x0 + fx * far, y0 + fy * far, c, 18);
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
      const rich = RICH * (1 + END_RICH * (1 - warm));
      r = grey + (r - grey) * rich;
      g = grey + (g - grey) * rich;
      b = grey + (b - grey) * rich;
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
      const a = Math.min(1, Math.max(
        dr > 0 ? dr / (256 - shown3[0]) : -dr / (shown3[0] + 1),
        dg > 0 ? dg / (256 - shown3[1]) : -dg / (shown3[1] + 1),
        db > 0 ? db / (256 - shown3[2]) : -db / (shown3[2] + 1)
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
  let paints = 0;
  let spent = 0;
  let slow = 0;
  const weigh = (ms) => {
    if (!rimFine || ms === 0) return;
    paints++;
    if (paints <= 3) return;
    spent += ms;
    if (paints < 11) return;
    const each = spent / (paints - 3);
    paints = spent = 0;
    slow = each < 8 ? 0 : slow + 1;
    if (slow < 2) return;
    slow = 0;
    rimFine = rimFine > 1 ? 1 : 0;
    if (rimFine) shapeRainbow();
    else ink?.clearRect(0, 0, rainbow.width, rainbow.height);
  };
  const uncover = (from2, to, sy = 1) => {
    const box = rowBox();
    const base = box.left;
    const real = marks();
    const paired = twins.length === real.length;
    for (const [i, mark] of real.entries()) {
      const still2 = shown ? "none" : "";
      const tab = mark.closest(".lg-tab");
      if (tab && tab.style.scale !== still2) tab.style.scale = still2;
      const drawing = mark.querySelector("svg");
      if (drawing && drawing.style.scale !== still2) drawing.style.scale = still2;
      let clip = "";
      let keep = "";
      if (shown) {
        const b = mark.getBoundingClientRect();
        const a = b.left - base - SPILL;
        const z = b.right - base + SPILL;
        const wide = b.width + 2 * SPILL;
        const badge = mark.querySelector("[data-badge]")?.getBoundingClientRect();
        const top = Math.min(b.top, badge?.top ?? b.top) - box.top - cy;
        const bottom = Math.max(b.bottom, badge?.bottom ?? b.bottom) - box.top - cy;
        const far = Math.max(Math.abs(top), Math.abs(bottom)) / sy;
        const deep = h / 2 - JOIN;
        const join = Math.min((to - from2) / 2, (h / 2 - Math.sqrt(Math.max(0, deep * deep - far * far))) * (to - from2) / w);
        let l = from2 + join;
        let r = to - join;
        if (badge) {
          if (l > badge.left - base && l < badge.right - base) l = badge.right - base;
          if (r > badge.left - base && r < badge.right - base) r = badge.left - base;
        }
        keep = "inset(50%)";
        if (r > a && l < z && l < r) {
          const x1 = Math.max(-SPILL, l - a - SPILL).toFixed(1);
          const x2 = Math.min(wide - SPILL, r - a - SPILL).toFixed(1);
          const y1 = -SPILL;
          const y2 = (b.height + SPILL).toFixed(1);
          const x0 = -SPILL;
          const x3 = (wide - SPILL).toFixed(1);
          let island = "";
          if (badge && badge.left - base >= l && badge.right - base <= r) {
            const rad = badge.height / 2 + 1.5;
            const mid = (badge.top + badge.bottom) / 2 - b.top;
            const ends = [badge.right - b.left - badge.height / 2, badge.left - b.left + badge.height / 2];
            const round = [];
            for (let n = 0; n <= 20; n++) {
              const side = n <= 10 ? 0 : 1;
              const angle = side ? Math.PI / 2 + (n - 11) / 9 * Math.PI : -Math.PI / 2 + n / 10 * Math.PI;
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
  const tick = (now) => {
    frame = 0;
    if (!row) return;
    const span = Math.min(0.25, last ? (now - last) / 1e3 : 1 / 60);
    last = now;
    const width = row.offsetWidth;
    if (aim && !aim.isConnected) aim = null;
    const chosen = held ? null : aim ?? nearestTab(x);
    const to = held ? finger : chosen ? centreOf(chosen) : x;
    let firm = held || flying;
    for (let left = span; left > 1e-6; ) {
      const dt2 = Math.min(left, 1 / 60);
      left -= dt2;
      if (flying && (!aim || Math.abs(x - to) < 12 && lift > 0.85)) flying = false;
      firm = held || flying;
      const k = !firm ? 240 : travelled > 8 ? 520 : 100;
      const damp = !firm ? 0.62 : travelled > 8 ? 0.58 : 0.8;
      v += (-k * (x - to) - 2 * damp * Math.sqrt(k) * v) * dt2;
      x += v * dt2;
      const lk = firm ? 320 : 260;
      lv += (-lk * (lift - (firm ? 1 : 0)) - 2 * (firm ? 0.55 : 0.9) * Math.sqrt(lk) * lv) * dt2;
      lift = Math.max(0, lift + lv * dt2);
      const goal = Math.min(1, Math.sqrt(Math.abs(v) / 1100)) * Math.min(1, lift);
      sv += (-380 * (st - goal) - 2 * 0.28 * Math.sqrt(380) * sv) * dt2;
      st = Math.max(-0.35, Math.min(1.2, st + sv * dt2));
    }
    const dt = span;
    const ends = tabs();
    const lo = Math.min(w / 2, ends.length ? centreOf(ends[0]) : w / 2);
    const hi = Math.max(width - w / 2, ends.length ? centreOf(ends[ends.length - 1]) : width - w / 2);
    const over = x < lo ? x - lo : x > hi ? x - hi : 0;
    const at = over ? (over < 0 ? lo : hi) + over * 0.35 : x;
    const up2 = Math.min(1, lift);
    const pull = Math.min(1, Math.abs(over) / 120) * up2;
    const fast = Math.max(0, Math.min(1, st));
    const kx = restW / w + (1 - restW / w) * lift;
    const ky = restH / h + (1 - restH / h) * lift;
    const sx = kx * (1 + 0.42 * st) * (1 - 0.22 * pull);
    const sy = ky * (1 / Math.sqrt(1 + 0.42 * st)) * (1 + 0.12 * pull);
    const mag = 1;
    if (shown) {
      const page = pageCopy();
      if (page !== pageWas && pageBox) {
        pageWas = page;
        pageBox.replaceChildren(...page ? [page.cloneNode(true)] : []);
        ground?.reset(null);
        inked = "";
      }
      drop.style.opacity = `${Math.min(1, lift * 6).toFixed(3)}`;
      const flat = pillEl();
      if (flat) flat.style.opacity = `${(1 - Math.min(1, lift * 6)).toFixed(3)}`;
      drop.style.left = `${(at - w / 2).toFixed(2)}px`;
      drop.style.top = `${(cy - h / 2).toFixed(2)}px`;
      drop.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      inside.style.transformOrigin = `${at.toFixed(2)}px ${cy.toFixed(2)}px`;
      inside.style.transform = `translate(${(w / 2 + ROOM - at).toFixed(2)}px, ${(h / 2 + ROOM - cy).toFixed(2)}px) scale(${(mag / sx).toFixed(4)}, ${(mag / sy).toFixed(4)})`;
      marksLayer.style.transformOrigin = `${at.toFixed(2)}px ${cy.toFixed(2)}px`;
      marksLayer.style.transform = `translate(${(w / 2 - at).toFixed(2)}px, ${(h / 2 - cy).toFixed(2)}px) scale(${(1 / sx).toFixed(4)}, ${(1 / sy).toFixed(4)})`;
      const began = performance.now();
      paintRainbow(at, sx, sy, mag, SPREAD * (0.75 + 0.5 * fast), up2);
      weigh(performance.now() - began);
      ground?.warm(2);
      row.style.translate = over ? `${(over * 0.06).toFixed(2)}px 0` : "";
      row.style.scale = over ? `${(1 + 0.03 * pull).toFixed(4)} ${(1 - 0.015 * pull).toFixed(4)}` : "";
      if (lift > 0.2) uncover(at - w * sx / 2, at + w * sx / 2, sy);
      else uncover(0, 0);
      drop.toggleAttribute("data-up", lift > 0.2);
    }
    glow += ((shown ? (0.35 + 0.5 * fast) * up2 : 0) - glow) * Math.min(1, dt * 12);
    if (rim && img && ctx) {
      const key = `${Math.round(at)}:${glow.toFixed(2)}`;
      if (key !== painted) {
        painted = key;
        paintLight(ctx, img, rim, at, glow);
      }
    }
    const settled = Math.abs(x - to) < 0.5 && Math.abs(v) < 4 && lift < 0.01 && Math.abs(lv) < 0.05 && Math.abs(st) < 5e-3 && Math.abs(sv) < 0.05;
    if (shown && !firm && settled) put(false);
    if (firm || shown || glow > 0.01 || !settled) frame = requestAnimationFrame(tick);
    else last = 0;
  };
  const wake = () => {
    frame || (frame = requestAnimationFrame(tick));
  };
  const put = (on) => {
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
  const along2 = (e) => e.clientX - rowBox().left;
  const down = (e) => {
    picked = -1e9;
    if (still.matches || !row || !e.target.closest?.(".lg-tab")) return;
    const pill = pillEl()?.getBoundingClientRect();
    if (!pill?.width) return;
    held = true;
    finger = along2(e);
    from = finger;
    travelled = 0;
    restW = pill.width;
    restH = pill.height;
    h = row.clientHeight * 1.17;
    w = Math.max(pill.width * 1.12, h * 1.45);
    cy = row.clientHeight / 2;
    Object.assign(drop.style, { width: `${w}px`, height: `${h}px` });
    if (!shown) {
      x = pill.left + pill.width / 2 - rowBox().left;
      v = 0;
      home = nearestTab(x);
    }
    aim = null;
    flying = false;
    paints = spent = 0;
    fill();
    put(true);
    uncover(0, 0);
    wake();
  };
  const move = (e) => {
    if (!held) return;
    finger = along2(e);
    travelled = Math.max(travelled, Math.abs(finger - from));
    wake();
  };
  const up = (e) => {
    if (!held) return;
    held = false;
    if (e.type === "pointerup") {
      const tab = nearestTab(along2(e));
      if (travelled <= 8 && tab) {
        aim = tab;
        flying = tab !== home;
      }
      choose(tab);
    }
    wake();
  };
  let picked = -1e9;
  const choose = (tab) => {
    if (!tab) return;
    picked = performance.now();
    tab.click();
  };
  const menu = (e) => {
    if (held || shown) e.preventDefault();
  };
  const clicked = (e) => {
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
    shape(next, cw, ch) {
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
    }
  };
}

// src/index.ts
var TABS = ":scope > a, :scope > button, :scope > [role='tab']";
var bars = /* @__PURE__ */ new WeakMap();
function groundOf(el) {
  for (let node = el; node; node = node.parentElement) {
    const colour2 = getComputedStyle(node).backgroundColor;
    if (colour2 && colour2 !== "transparent" && !/rgba\(.*,\s*0\)$/.test(colour2) && !/\/\s*0\)$/.test(colour2)) return colour2;
  }
  return "#ffffff";
}
function liquidGlass(nav) {
  const had = bars.get(nav);
  if (had) return had.stop;
  const added = [];
  const tabs = () => [...nav.querySelectorAll(TABS)];
  const wrapped = [];
  for (const tab of tabs()) {
    tab.classList.add("lg-tab");
    for (const node of [...tab.childNodes]) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        const label = document.createElement("span");
        label.className = "lg-label";
        node.replaceWith(label);
        label.append(node);
        wrapped.push([node, label]);
      }
    }
    for (const kid of tab.children) if (!kid.hasAttribute("data-badge")) kid.classList.add("lg-mark");
  }
  const host = document.createElement("span");
  host.className = "lg-lens";
  host.setAttribute("aria-hidden", "true");
  host.inert = true;
  const pill = document.createElement("span");
  pill.className = "lg-pill";
  pill.setAttribute("aria-hidden", "true");
  nav.classList.add("lg-bar");
  nav.prepend(host, pill);
  added.push(host, pill);
  const ground = !getComputedStyle(nav).getPropertyValue("--lg-ground").trim();
  const paint = () => {
    if (ground) nav.style.setProperty("--lg-ground", groundOf(nav.parentElement));
  };
  paint();
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", paint);
  const place = () => {
    const now = tabs().find((t) => t.getAttribute("aria-current") && t.getAttribute("aria-current") !== "false");
    if (!now) {
      pill.style.opacity = "0";
      return;
    }
    const inset = parseFloat(getComputedStyle(nav).getPropertyValue("--lg-pill-inset")) || 4;
    pill.style.opacity = "";
    pill.style.width = `${now.offsetWidth}px`;
    pill.style.height = `${nav.clientHeight - 2 * inset}px`;
    pill.style.transform = `translate(${now.offsetLeft}px, ${inset}px)`;
  };
  place();
  const ready = requestAnimationFrame(() => requestAnimationFrame(() => nav.setAttribute("data-lg-ready", "")));
  const look = new MutationObserver(place);
  look.observe(nav, { subtree: true, attributes: true, attributeFilter: ["aria-current"] });
  const size = new ResizeObserver(place);
  size.observe(nav);
  void document.fonts?.ready.then(place);
  const clicked = (e) => {
    if (nav.hasAttribute("data-liquid-manual")) return;
    const tab = e.target.closest(".lg-tab");
    if (!tab || !nav.contains(tab)) return;
    for (const t of tabs()) {
      if (t === tab) t.setAttribute("aria-current", "page");
      else t.removeAttribute("aria-current");
    }
  };
  nav.addEventListener("click", clicked);
  const lens = glassLens(host);
  const stop = () => {
    lens();
    look.disconnect();
    size.disconnect();
    cancelAnimationFrame(ready);
    nav.removeEventListener("click", clicked);
    scheme.removeEventListener("change", paint);
    for (const el of added) el.remove();
    for (const [text, label] of wrapped) label.replaceWith(text);
    for (const el of nav.querySelectorAll(".lg-tab, .lg-mark")) el.classList.remove("lg-tab", "lg-mark");
    nav.removeAttribute("data-lg-ready");
    nav.classList.remove("lg-bar");
    if (ground) nav.style.removeProperty("--lg-ground");
    bars.delete(nav);
  };
  bars.set(nav, { stop });
  return stop;
}
function liquidGlassAll(root = document) {
  for (const nav of root.querySelectorAll("[data-liquid-glass]")) liquidGlass(nav);
}
if (typeof document !== "undefined") {
  const start = () => {
    liquidGlassAll();
    new MutationObserver((list) => {
      for (const m of list) {
        for (const node of m.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          if (node.matches("[data-liquid-glass]")) liquidGlass(node);
          else liquidGlassAll(node);
        }
        for (const node of m.removedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          for (const nav of [node, ...node.querySelectorAll("[data-liquid-glass]")]) bars.get(nav)?.stop();
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
}
export {
  liquidGlass,
  liquidGlassAll
};
