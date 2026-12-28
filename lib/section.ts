// Which tab a page belongs to. The tab bar uses it to light the open tab, so Weight stays lit
// while you're in Nutrition and Fitness stays lit in Edit plan.
export type Section = "plan" | "fitness" | "weight";

const PATHS: Record<Section, string[]> = {
  plan: ["/plan"],
  fitness: ["/workouts"], // Edit plan (/workouts/plan) too: it opens from Fitness
  weight: ["/weight", "/food"], // Nutrition opens from the Weight tab
};

/** The tab a page belongs to, or null for pages outside the tabs (Settings, sign-in). */
export function sectionFor(pathname: string): Section | null {
  const sections = Object.keys(PATHS) as Section[];
  return (
    sections.find((section) => PATHS[section].some((path) => pathname === path || pathname.startsWith(`${path}/`))) ??
    null
  );
}
