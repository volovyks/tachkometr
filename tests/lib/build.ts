// Builds the static pages into a temporary folder, as the workflows do.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT, BUILD_DIR } from "../../scripts/lib/site.ts";

export const run = (command: string, script: string, ...options: string[]) =>
  execFileSync(command, [join(ROOT, "scripts", script), ...options], { encoding: "utf8" });

/** A temporary folder, deleted when the tests end. files: what to copy into it from the built site. */
export function temporarySite(files: string[] = []) {
  const dir = mkdtempSync(join(tmpdir(), "tachkometr-"));
  for (const file of files) cpSync(join(BUILD_DIR, file), join(dir, file), { recursive: true });
  const remove = () => rmSync(dir, { recursive: true, force: true });
  process.once("exit", remove);
  return { dir, remove, read: (path: string) => readFileSync(join(dir, path), "utf8") };
}
