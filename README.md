<p align="center">
  <img src="docs/images/hero.gif" alt="A glass tab bar sliding its lens between tabs while coloured cards scroll underneath" width="720">
</p>

<h1 align="center">liquid-glass</h1>

<p align="center">
  A floating glass tab bar for the web, with a lens you can drag along it.<br>
  One stylesheet, one script, about 14 kB gzipped, no dependencies.
</p>

<p align="center">
  <a href="https://gking09.github.io/liquid-glass/">Live demo</a> &nbsp;·&nbsp;
  <a href="#quick-start">Quick start</a> &nbsp;·&nbsp;
  <a href="#customise">Customise</a> &nbsp;·&nbsp;
  <a href="#good-to-know">Good to know</a>
</p>

<br>

The middle of the bar is frosted. The rim bends whatever scrolls underneath it, with a faint colour split at the edge. Press a tab and a lens lifts out of the bar. Slide it along and it stretches and squashes as it moves, then settles on the tab you let go over.

<br>

<table>
  <tr>
    <td width="50%"><img src="docs/images/rest.jpg" alt="The bar at rest over a blue and teal gradient, with Home selected"></td>
    <td width="50%"><img src="docs/images/lens.jpg" alt="The lens lifted over the Saved tab, showing the gradient behind it"></td>
  </tr>
  <tr>
    <td align="center"><sub>At rest</sub></td>
    <td align="center"><sub>Lifted over a tab</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/bend.jpg" alt="Black and white stripes behind the bar, blurred in the middle and bent at the rim"></td>
    <td width="50%"><img src="docs/images/dark.jpg" alt="The bar and lens in dark mode over a blue and teal gradient"></td>
  </tr>
  <tr>
    <td align="center"><sub>Stripes show the bend</sub></td>
    <td align="center"><sub>Dark mode follows the system</sub></td>
  </tr>
</table>

## Quick start

Add the stylesheet and the script, then mark your tab bar with `data-liquid-glass`.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/gking09/liquid-glass@main/dist/liquid-glass.min.css">
<script src="https://cdn.jsdelivr.net/gh/gking09/liquid-glass@main/dist/liquid-glass.min.js" defer></script>

<nav data-liquid-glass aria-label="Main">
  <a href="#home" aria-current="page"><svg>…</svg><span>Home</span></a>
  <a href="#search"><svg>…</svg><span>Search</span></a>
  <a href="#saved"><svg>…</svg><span>Saved</span></a>
</nav>
```

That is the whole setup. The bar is found on its own and fixes itself to the bottom of the screen, above the home indicator on a phone.

Each tab is a link or a button holding an icon and a label, so tabs keep their normal keyboard and screen reader behaviour. Mark the current one with `aria-current`. Clicking a tab moves it for you. If your router does that, add `data-liquid-manual` to the bar and the script leaves the selection alone.

To host the files yourself, copy `liquid-glass.min.css` and `liquid-glass.min.js` from [`dist/`](dist). To use it from a bundler:

```sh
npm install github:gking09/liquid-glass
```

```js
import "liquid-glass";
import "liquid-glass/style.css";
```

Bars on the page, and any added later, are picked up automatically. For a bar you build in script, call `liquidGlass(nav)`. It returns a function that switches that bar off again. `liquidGlassAll(root)` runs the same search the script does on load, for a part of the page you add yourself.

## Customise

Everything you would want to change is a CSS variable on the bar.

```css
[data-liquid-glass] {
  --lg-accent: #e11d48;   /* selected tab, and the tint inside the lens */
  --lg-ink: #475569;      /* unselected tabs */
  --lg-glass: #fff1f2;    /* the glass's own colour */
  --lg-height: 72px;
  --lg-blur: 12px;        /* frost in the middle */
}
```

<p align="center">
  <img src="docs/images/custom.jpg" alt="The same bar restyled with a rose accent, a warmer glass and a taller body" width="560">
</p>

| Variable | What it does | Default |
| --- | --- | --- |
| `--lg-accent` | The selected tab, and the tint of the lens | `#2563eb` |
| `--lg-ink` | An unselected tab | `#4b5563` |
| `--lg-glass` | The glass's own colour | `#ffffff` |
| `--lg-rim` | The lit edge | `#ffffff` |
| `--lg-ground` | The page colour behind the bar. Found for you | page background |
| `--lg-height` | Bar height | `64px` |
| `--lg-inset` | Gap from the screen edges | `12px` |
| `--lg-max-width` | How wide it grows | `480px` |
| `--lg-blur` | Frost in the middle | `6px` |
| `--lg-bend` | How hard the rim bends the page, in pixels | `22` |
| `--lg-rainbow` | `1` for the colour split at the rim, `0` for none | `1` |
| `--lg-badge` | Badge colour | `#f59e0b` |
| `--lg-pill-inset` | Space around the selected tab's pill | `4px` |
| `--lg-font-size`, `--lg-icon-size` | Label and icon size | `11px`, `22px` |

Attributes on the bar:

| Attribute | What it does |
| --- | --- |
| `data-liquid-glass` | Turns the element into a glass bar |
| `data-liquid-manual` | You change the selected tab yourself |
| `data-liquid-page="#app"` | The element the bar copies and bends. Defaults to `<main>`, then `<body>` |
| `data-liquid-tint="off"` | Leaves out the faint wash of the colour behind the glass, keeping only the frosted blur |
| `data-theme="dark"` or `"light"` | Forces a theme. Without it, the system setting decides. Works on the bar or the page |

A badge is anything with `data-badge` placed inside the icon's wrapper:

```html
<a href="#saved"><span><svg>…</svg><i data-badge>3</i></span><span>Saved</span></a>
```

The [live demo](https://gking09.github.io/liquid-glass/) has sliders for most of these, so you can find a look before you write any CSS.

## Good to know

- When a phone is running at half speed, as in Low Power Mode, the script-driven rim and lens switch off and you get plain frosted glass, which stays smooth. It checks again as you scroll and switches back once the phone is up to speed.
- Reduced transparency and increased contrast give a solid bar. Reduced motion turns off the tab and pill transitions.
- The rim sees a copy of the page. Styles that only apply because of where an element sits, such as `main .card { … }`, do not carry over to the copy, so a card styled that way can look different at the rim. Classes on the element itself are fine.
- It is built and checked in Safari on iOS and in Chrome. Firefox is not tested.
- Text under the bar is blurred in the middle and bent at the rim, so leave some bottom padding on your page so the last row can scroll clear.

## How it works

The middle of the bar is a `backdrop-filter` blur. The rim is a copy of your page, kept in step with the scroll position and bent by an SVG displacement filter, with each colour channel displaced a little differently to get the split at the edge. The lens uses the same copy on a smaller shape, moved by springs that give it the squash and stretch. The copy and the colour sampling are done in script, so your markup stays as it is.

## Develop

```bash
npm install
npm run build      # writes dist/ and docs/
npm test
npm run demo       # serves the demo on :5230
```

## Licence and credit

MIT. See [LICENSE](LICENSE) and [NOTICE](NOTICE). Made by [George King](https://github.com/gking09). Keep the copyright line, and if you ship something with it, a link back to this repo is appreciated.
