import { glassLens } from "./lens";

/**
 * A floating glass tab bar. Put `data-glass-tabbar` on a <nav> whose children
 * are links or buttons, load the stylesheet and this script, and it works:
 *
 *   <nav data-glass-tabbar aria-label="Main">
 *     <a href="#home" aria-current="page"><svg>…</svg><span>Home</span></a>
 *     <a href="#search"><svg>…</svg><span>Search</span></a>
 *   </nav>
 *
 * Everything else is CSS variables (see the README). `glassTabbar(nav)` is
 * there for a bar made after the page loads; bars on the page, and any added
 * later, are found on their own.
 */

const TABS = ":scope > a, :scope > button, :scope > [role='tab']";

type Bar = { stop: () => void };
const bars = new WeakMap<HTMLElement, Bar>();

/** The first colour that is not clear, going up from `el`: what the page looks like behind the bar. */
function groundOf(el: Element | null): string {
  for (let node = el; node; node = node.parentElement) {
    const colour = getComputedStyle(node).backgroundColor;
    if (colour && colour !== "transparent" && !/rgba\(.*,\s*0\)$/.test(colour) && !/\/\s*0\)$/.test(colour)) return colour;
  }
  return "#ffffff";
}

/** Switches the bar on; returns the function that takes it off again. */
export function glassTabbar(nav: HTMLElement): () => void {
  const had = bars.get(nav);
  if (had) return had.stop;

  const added: Element[] = [];
  const tabs = () => [...nav.querySelectorAll<HTMLElement>(TABS)];

  /* Each tab is some marks (an icon, a label) and maybe a badge. Bare text becomes a label. */
  const wrapped: [Text, HTMLElement][] = [];
  for (const tab of tabs()) {
    tab.classList.add("gt-tab");
    for (const node of [...tab.childNodes]) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        const label = document.createElement("span");
        label.className = "gt-label";
        node.replaceWith(label);
        label.append(node);
        wrapped.push([node as Text, label]);
      }
    }
    for (const kid of tab.children) if (!kid.hasAttribute("data-badge")) kid.classList.add("gt-mark");
  }

  const host = document.createElement("span");
  host.className = "gt-lens";
  host.setAttribute("aria-hidden", "true");
  host.inert = true;
  const pill = document.createElement("span");
  pill.className = "gt-pill";
  pill.setAttribute("aria-hidden", "true");
  nav.classList.add("gt-bar");
  nav.prepend(host, pill);
  added.push(host, pill);

  /* The colour behind the bar, unless the page has said what it is. */
  const ground = !getComputedStyle(nav).getPropertyValue("--gt-ground").trim();
  const paint = () => {
    if (ground) nav.style.setProperty("--gt-ground", groundOf(nav.parentElement));
  };
  paint();
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", paint);

  /* The flat highlight sits on the current tab. */
  const place = () => {
    const now = tabs().find((t) => t.getAttribute("aria-current") && t.getAttribute("aria-current") !== "false");
    if (!now) {
      pill.style.opacity = "0";
      return;
    }
    const inset = parseFloat(getComputedStyle(nav).getPropertyValue("--gt-pill-inset")) || 4;
    pill.style.opacity = "";
    pill.style.width = `${now.offsetWidth}px`;
    pill.style.height = `${nav.clientHeight - 2 * inset}px`;
    pill.style.transform = `translate(${now.offsetLeft}px, ${inset}px)`;
  };
  place();
  /* Two frames on, so the first placement does not slide in from nowhere. */
  const ready = requestAnimationFrame(() => requestAnimationFrame(() => nav.setAttribute("data-gt-ready", "")));

  const look = new MutationObserver(place);
  look.observe(nav, { subtree: true, attributes: true, attributeFilter: ["aria-current"] });
  const size = new ResizeObserver(place);
  size.observe(nav);
  void document.fonts?.ready.then(place);

  /* A tap on a tab makes it the current one, unless the page says it keeps that to itself. */
  const clicked = (e: Event) => {
    if (nav.hasAttribute("data-glass-manual")) return;
    const tab = (e.target as Element).closest<HTMLElement>(".gt-tab");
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
    for (const el of nav.querySelectorAll(".gt-tab, .gt-mark")) el.classList.remove("gt-tab", "gt-mark");
    nav.removeAttribute("data-gt-ready");
    nav.classList.remove("gt-bar");
    if (ground) nav.style.removeProperty("--gt-ground");
    bars.delete(nav);
  };
  bars.set(nav, { stop });
  return stop;
}

/** Finds every bar on the page, now and as the page changes. */
export function glassTabbars(root: ParentNode = document): void {
  for (const nav of root.querySelectorAll<HTMLElement>("[data-glass-tabbar]")) glassTabbar(nav);
}

if (typeof document !== "undefined") {
  const start = () => {
    glassTabbars();
    new MutationObserver((list) => {
      for (const m of list) {
        for (const node of m.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          if (node.matches("[data-glass-tabbar]")) glassTabbar(node);
          else glassTabbars(node);
        }
        for (const node of m.removedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          for (const nav of [node, ...node.querySelectorAll<HTMLElement>("[data-glass-tabbar]")]) bars.get(nav)?.stop();
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
}
