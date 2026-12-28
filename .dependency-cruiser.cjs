// Purpose: the import-layer rule of the add-architecture-guards change (I6) —
//   dependencies between src/ modules point downward only, and apps/ sits
//   above all of src/.
// Responsibilities: classify every src/ directory (and root module) into a
//   layer, forbid edges into a higher layer, forbid same-layer edges between
//   directories not listed in SIBLING_EDGES, forbid unclassified modules,
//   and forbid any src/ import of apps/.
// Rationale: openspec/changes/add-architecture-guards is the design authority.
//   Today's violations live in tools/layers-baseline.json and only shrink;
//   tools/layers-check.sh is the gate, not the depcruise exit code.

/** Bottom to top. A name ending in .ts is a root module, otherwise a directory. */
const LAYERS = [
  ["label.ts", "refs.ts", "portable.ts"],
  ["views", "effects", "events", "model", "core.ts"],
  ["render", "components", "ui", "app", "scrollytelling"],
  ["spa", "interop", "dom.ts", "index.ts"],
];

/** The same-layer edges that existed when the gate landed. */
const SIBLING_EDGES = {
  "refs.ts": ["label.ts"],
  "portable.ts": ["label.ts", "refs.ts"],
  effects: ["views"],
  events: ["model", "views"],
  model: ["effects"],
  "core.ts": ["effects", "events", "views"],
  render: ["ui"],
  components: ["app", "render", "ui"],
  ui: ["app", "components"],
  scrollytelling: ["components"],
  spa: ["interop"],
  "dom.ts": ["interop"],
  "index.ts": ["interop"],
};

const pathOf = (names) =>
  `^src/(?:${names.map((n) => (n.endsWith(".ts") ? `${n.replace(".", "\\.")}$` : `${n}/`)).join("|")})`;

const downwardOnly = LAYERS.flatMap((layer, depth) =>
  layer.map((name) => {
    const higher = LAYERS.slice(depth + 1).flat();
    const siblings = layer.filter((s) => s !== name && !SIBLING_EDGES[name]?.includes(s));
    return {
      name: `layers-from-${name}`,
      severity: "error",
      from: { path: pathOf([name]) },
      to: { path: pathOf([...higher, ...siblings]) },
    };
  }),
);

const classified = pathOf(LAYERS.flat());

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    ...downwardOnly,
    {
      /** apps/ is the top layer: it imports the library, never the reverse. */
      name: "library-never-imports-apps",
      severity: "error",
      from: { path: "^src/" },
      to: { path: "^apps/" },
    },
    {
      name: "unclassified-importer",
      severity: "error",
      from: { path: "^src/", pathNot: classified },
      to: {},
    },
    {
      name: "unclassified-target",
      severity: "error",
      from: {},
      to: { path: "^src/", pathNot: classified },
    },
  ],
  options: {
    /** Type-only imports are layer edges too: they survive into the emitted .d.ts. */
    tsPreCompilationDeps: true,
    doNotFollow: { path: "node_modules" },
  },
};
