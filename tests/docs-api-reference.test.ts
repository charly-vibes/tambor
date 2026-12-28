// @vitest-environment node
/**
 * Purpose: the API-reference delivery contract (consolidate-public-surface
 *   4.4) — `npm run api-docs` must emit the TypeDoc reference over the
 *   FIVE public entries' emitted declarations (dist/*.d.ts), the docs
 *   shell must carry the api-reference page wired from that emission
 *   (tools/gen_docs_content.py --api-json), and `mount` must be
 *   documented from its declaration, not from prose.
 * Responsibilities: run the real script under its own lock-free dir
 *   (docs/api/ — generated, gitignored, deployed next to ai/), then
 *   assert (1) the HTML + JSON model exist and name every entry, (2) the
 *   /spa module documents mount with its real TSDoc, (3) the regenerated
 *   shell registry gains the api-reference row + loader resolving to a
 *   real module whose body names the entries and mount.
 * Rationale: design D5 — reference from declarations (the hand-written
 *   reference was already stale: mountDemo was documented nowhere); the
 *   docs shell links it through the generated page, ai/llms.txt through
 *   its API-reference section. The script is the enforcement: this test
 *   runs it exactly as CI's deploy workflow does.
 */

// @ts-expect-error node:child_process has no type declarations here
import { spawnSync } from "node:child_process";
// @ts-expect-error node:fs has no type declarations here
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
// @ts-expect-error node:os has no type declarations here
import { tmpdir } from "node:os";
// @ts-expect-error node:path has no type declarations here
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const API_DIR = resolve("docs/api");
const API_JSON = join(API_DIR, "typedoc.json");

/** The five public entries' typedoc modules (entry point stems). */
const ENTRY_MODULES = ["index", "core", "components", "spa/mount", "dom"];

interface Reflection {
  readonly name: string;
  readonly kind?: number;
  readonly comment?: { readonly summary?: ReadonlyArray<{ readonly text?: string }> };
  readonly children?: readonly Reflection[];
  /** a function declaration documents through its call signatures */
  readonly signatures?: readonly Reflection[];
}

function commentText(r: Reflection): string {
  return (r.comment?.summary ?? [])
    .map((part) => part.text ?? "")
    .join("")
    .trim();
}

describe("docs api reference — p_docs_api_reference", () => {
  const run = spawnSync("npm", ["run", "api-docs", "--silent"], {
    encoding: "utf8",
  });

  it("p_docs_api_reference_emits: npm run api-docs emits the HTML + JSON model over the five public entries", () => {
    expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0);
    expect(existsSync(join(API_DIR, "index.html"))).toBe(true);
    expect(existsSync(API_JSON)).toBe(true);
    const model = JSON.parse(readFileSync(API_JSON, "utf8")) as {
      readonly children?: readonly Reflection[];
    };
    const modules = (model.children ?? []).map((m) => m.name).sort();
    expect(modules).toEqual([...ENTRY_MODULES].sort());
    /** the emitted HTML index names the package and version */
    const html = readFileSync(join(API_DIR, "index.html"), "utf8");
    expect(html).toContain("@charly-vibes/tambor");
  }, 240_000);

  it("p_docs_api_reference_mount_documented: the ./spa module documents mount from its declaration TSDoc", () => {
    const model = JSON.parse(readFileSync(API_JSON, "utf8")) as {
      readonly children?: readonly Reflection[];
    };
    const spa = (model.children ?? []).find((m) => m.name === "spa/mount");
    expect(spa, "spa/mount module missing from the typedoc model").toBeTruthy();
    const mount = (spa?.children ?? []).find((r) => r.name === "mount");
    expect(mount, "mount reflection missing — the entry must export it").toBeTruthy();
    // a function declaration documents through its call signature
    const signature = (mount?.signatures ?? [])[0];
    expect(signature, "mount has no call signature").toBeTruthy();
    const doc = commentText(signature!);
    expect(doc).toContain("mount(document, el, app");
    expect(doc).toContain("size");
    // MountOptions carries the per-field docs the reference renders
    const options = (spa?.children ?? []).find((r) => r.name === "MountOptions");
    expect(options).toBeTruthy();
    const sizeField = (options?.children ?? []).find((r) => r.name === "size");
    expect(commentText(sizeField!)).toContain('"container"');
  }, 60_000);

  it("p_docs_api_reference_shell_page: the regenerated shell registry gains the api-reference row whose loader resolves", () => {
    const out = mkdtempSync(join(tmpdir(), "docs-api-"));
    try {
      const gen = spawnSync(
        "python3",
        [
          "tools/gen_docs_content.py",
          "--api-json",
          API_JSON,
          "--out",
          out,
        ],
        { encoding: "utf8" },
      );
      expect(gen.status, gen.stderr).toBe(0);
      const emitted = readdirSync(out).sort();
      expect(emitted).toContain("api-reference.ts");
      const registry = readFileSync(join(out, "registry.ts"), "utf8");
      expect(registry).toContain('"api-reference"');
      /**
       * the loader resolves to the emitted module (publish order: pages
       * first, registry last — the content-generator race contract)
       */
      expect(
        registry.includes('import("./api-reference.ts")'),
        "api-reference loader missing",
      ).toBe(true);
      const page = readFileSync(join(out, "api-reference.ts"), "utf8");
      /**
       * the module embeds the body as a JSON string — decode it so the
       * assertions read the real text, not the \u escapes
       */
      const body = JSON.parse(
        page.match(/export const content = ("(?:.|\n)*");/)![1]!,
      ) as string;
      for (const entry of [
        "@charly-vibes/tambor — ",
        "@charly-vibes/tambor/core — ",
        "@charly-vibes/tambor/components — ",
        "@charly-vibes/tambor/spa — ",
        "@charly-vibes/tambor/dom — ",
      ]) {
        expect(body, entry).toContain(entry);
      }
      // deepened from the JSON model: export lists name makeApp and mount
      expect(body).toContain("mount");
      expect(body).toContain("makeApp");
      expect(body).toContain("mount, whenHostFontsReady");
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 120_000);
});
