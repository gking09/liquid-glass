# liquid-glass

A floating glass tab bar for the web. The middle is frosted, the rim bends whatever scrolls underneath it, and pressing a tab lifts a lens you can slide along the bar.

One stylesheet, one script, no setup.

## Use it

```html
<link rel="stylesheet" href="liquid-glass.min.css">
<script src="liquid-glass.min.js" defer></script>

<nav data-liquid-glass aria-label="Main">
  <a href="#home" aria-current="page"><svg>…</svg><span>Home</span></a>
  <a href="#search"><svg>…</svg><span>Search</span></a>
  <a href="#saved"><svg>…</svg><span>Saved</span></a>
</nav>
```

That's the whole install. Copy the two files from `dist/`, or add the package from GitHub and import it in a bundler:

```sh
npm install github:gking09/liquid-glass
```

```js
import "liquid-glass";
import "liquid-glass/style.css";
```

Each tab is a link or a button holding an icon and a label. Mark the current one with `aria-current`. Clicking a tab moves it for you; add `data-liquid-manual` to the bar if your router does that instead.

Bars on the page, and any added later, are found on their own. For a bar you build in script, call `liquidGlass(nav)`. It returns a function that switches the bar off again.

## Change it

Everything you'd want to change is a CSS variable on the bar.

```css
[data-liquid-glass] {
  --lg-accent: #e11d48;   /* selected tab, and the colour inside the lens */
  --lg-blur: 10px;        /* frost in the middle */
  --lg-height: 72px;
}
```

| Variable | What it does | Default |
| --- | --- | --- |
| `--lg-accent` | The selected tab and the lens | `#2563eb` |
| `--lg-ink` | An unselected tab | `#4b5563` |
| `--lg-glass` | The glass's own colour | `#ffffff` |
| `--lg-rim` | The lit edge | `#ffffff` |
| `--lg-ground` | The page colour behind the bar. Found for you | page background |
| `--lg-height` | Bar height | `64px` |
| `--lg-inset` | Gap from the screen edges | `12px` |
| `--lg-max-width` | How wide it grows | `480px` |
| `--lg-blur` | Frost in the middle | `6px` |
| `--lg-bend` | How hard the rim bends the page, in pixels | `22` |
| `--lg-rainbow` | `1` for the colour fringe at the rim, `0` for none | `1` |
| `--lg-badge` | Badge colour | `#f59e0b` |
| `--lg-pill-inset` | Space around the selected tab's pill | `4px` |
| `--lg-font-size`, `--lg-icon-size` | Label and icon size | `11px`, `22px` |

Dark mode follows the system. Force it with `data-theme="dark"` (or `"light"`) on the bar or the page.

A badge is anything with `data-badge` placed inside the icon's wrapper:

```html
<a href="#saved"><span><svg>…</svg><i data-badge>3</i></span><span>Saved</span></a>
```

The glass takes a faint wash of the colour behind it. Add `data-liquid-tint="off"` to the bar to leave that out and keep only the frosted blur.

By default the bar copies `<main>`, or `<body>` if there isn't one. Point it somewhere else with `data-liquid-page="#app"`.

## Good to know

- **Low Power Mode.** When a phone is drawing at half speed, the script-driven rim and lens switch off and you get plain frosted glass, which stays smooth. It checks again as you scroll and switches back once the phone is up to speed.
- **Reduced transparency and increased contrast** give a solid bar. Reduced motion turns off the tab and pill transitions.
- **The rim sees a copy of the page.** Styles that only apply because of where an element sits, such as `main .card { … }`, don't carry over to the copy, so a card styled that way can look different at the rim. Classes on the element itself are fine.
- **Browsers.** Built and checked in Safari on iOS and in Chrome. Firefox isn't tested.
- **Text under the bar** is blurred in the middle and bent at the rim, so keep some bottom padding on your page so the last row can scroll clear.

## Develop

```bash
npm install
npm run build      # writes dist/ and docs/
npm test
npm run demo       # serves the demo on :5230
```

The demo in `docs/` has sliders for the variables above.

## Licence and credit

MIT. See [LICENSE](LICENSE) and [NOTICE](NOTICE). Made by [George King](https://github.com/gking09). Keep the copyright line, and if you ship something with it, a link back to this repo is appreciated.
