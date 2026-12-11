/** Switches a bar on; returns the function that takes it off. */
export function glassTabbar(nav: HTMLElement): () => void;
/** Finds every [data-glass-tabbar] under `root`. Bars on the page are found on their own. */
export function glassTabbars(root?: ParentNode): void;
