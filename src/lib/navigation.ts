export type NavigationLink = { label: string; href: string };

export const DEFAULT_NAVIGATION: NavigationLink[] = [
  { label: "Shop All", href: "/shop" },
  { label: "Build a 3-Pack", href: "/bundles" },
  { label: "Lookbook", href: "/lookbook" },
  { label: "Bulk / B2B", href: "/bulk" },
  { label: "About", href: "/about" },
  { label: "Track Order", href: "/track" },
];

export function parseNavigation(value: unknown): NavigationLink[] | null {
  if (!Array.isArray(value) || value.length > 12) return null;
  const links: NavigationLink[] = [];
  for (const item of value) {
    if (typeof item?.label !== "string" || typeof item?.href !== "string") return null;
    const label = item.label.trim();
    const href = item.href.trim();
    if (!label || label.length > 35 || href.length > 240 || !/^\/(?!\/)[^\\\s]*$/.test(href)) return null;
    links.push({ label, href });
  }
  return links;
}
