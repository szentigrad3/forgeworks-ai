/**
 * Native Project Sources: a persistent registry of project directories
 * with metadata, managed through `projects.sources` in the agent config.
 *
 * Each source entry names a project directory the user wants the agent
 * to know about, with an optional display name and description. The
 * registry is stored in config.json and read on every start; entries are
 * never auto-discovered — the operator adds them explicitly.
 *
 * The registry feeds `os.fs.locate_project` as an additional candidate
 * source alongside cwd, session history and configured roots, so a
 * registered project can be found by name from any working directory.
 */

import type { UserProjectSource, RuntimeProjectSource } from "./tool-config.js";

export interface ProjectSourceEntry {
  /** Canonical absolute path of the project directory. */
  path: string;
  /** Human-readable display name; defaults to the directory basename. */
  name?: string;
  /** Optional description of what the project is. */
  description?: string;
}

/** Parse raw project source entries from config, keeping only valid ones. */
export function parseProjectSources(
  raw: readonly UserProjectSource[],
): ProjectSourceEntry[] {
  const out: ProjectSourceEntry[] = [];
  for (const s of raw) {
    if (typeof s.path !== "string" || s.path.length === 0) continue;
    out.push({
      path: s.path,
      ...(s.name ? { name: s.name } : {}),
      ...(s.description ? { description: s.description } : {}),
    });
  }
  return out;
}

/** Runtime project sources, resolved from config with display names filled in. */
export function resolveProjectSources(
  sources: readonly RuntimeProjectSource[],
): ProjectSourceEntry[] {
  return sources.map((s) => ({
    path: s.path,
    name: s.name ?? s.path.split("/").pop() ?? s.path,
    ...(s.description ? { description: s.description } : {}),
  }));
}
