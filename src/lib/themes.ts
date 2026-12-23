export type ThemeDef = {
  id: string;
  name: string;
  blurb: string;
  mode: "dark" | "light";
  swatch: [string, string, string];
};

export const THEMES: ThemeDef[] = [
  { id: "ember", name: "Ember", blurb: "warm charcoal + amber — the house look", mode: "dark", swatch: ["#131010", "#e6a244", "#4fa39c"] },
  { id: "obsidian", name: "Obsidian", blurb: "near-black, cool steel accents", mode: "dark", swatch: ["#0b0e12", "#6fb3e0", "#8f9bd6"] },
  { id: "moss", name: "Moss", blurb: "deep forest with lime energy", mode: "dark", swatch: ["#0b120e", "#b7d95a", "#4fa39c"] },
  { id: "dusk", name: "Dusk", blurb: "aubergine dark with orchid", mode: "dark", swatch: ["#120c17", "#d98bd0", "#7f8ac4"] },
  { id: "rust", name: "Foundry", blurb: "iron greys with hot orange", mode: "dark", swatch: ["#15161a", "#e2703a", "#9aa7b1"] },
  { id: "paper", name: "Paper", blurb: "bright cream desk, ink type", mode: "light", swatch: ["#f7f2e7", "#a5661a", "#2f7f78"] },
  { id: "linen", name: "Linen", blurb: "soft warm grey, sage accents", mode: "light", swatch: ["#f4f1ec", "#5c7d4f", "#b5652e"] },
  { id: "arctic", name: "Arctic", blurb: "clean white and cold blue", mode: "light", swatch: ["#f4f8fc", "#1f6fb2", "#0f8f86"] },
  { id: "contrast", name: "High contrast", blurb: "pure black/white, yellow signal", mode: "dark", swatch: ["#000000", "#ffd400", "#00e5ff"] },
];

export const THEME_IDS = THEMES.map((t) => t.id);

export function themeById(id: string | null | undefined): ThemeDef {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function applyTheme(id: string, density: "cozy" | "compact" = "cozy") {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = themeById(id).id;
  root.dataset.density = density;
  try {
    localStorage.setItem("cadence.theme", root.dataset.theme);
    localStorage.setItem("cadence.density", density);
  } catch {
    /* ignore */
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  const color = getComputedStyle(root).getPropertyValue("--color-ink-950").trim();
  if (meta && color) meta.setAttribute("content", color);
}
