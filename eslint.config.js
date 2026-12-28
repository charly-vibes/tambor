// eslint.config.js — flat config (tambor-ip9)
// Scope mirrors tsconfig include (src/**, apps/**, tests/**, vitest.config.ts);
// dist/, demo-dist/, and scripts are ignored (no tsconfig coverage).
// The three rules from the chat-773745b6 audit: no-floating-promises,
// switch-exhaustiveness-check, no-unnecessary-condition. The Node/Elem
// unions are exactly where exhaustiveness pays.
import eslint from "@eslint/js";
import tseslint from "typescript-eslint";
import { moduleStateProcessor, moduleStateSelectors } from "./tools/module-state-lint.mjs";

const literalColorSelectors = [
  {
    selector: "VariableDeclarator[id.typeAnnotation.typeAnnotation.typeName.name='Color'] > ArrayExpression",
    message: "Use a theme token (ambientColor / tokenValue), not a literal color.",
  },
  {
    selector: "CallExpression[callee.name='withColor'] > ArrayExpression",
    message: "Use a theme token (ambientColor / tokenValue), not a literal color.",
  },
  {
    // an untyped or cast RGB(A) literal: three or four elements,
    // the first three plain numbers
    selector:
      "ArrayExpression[elements.length>=3][elements.length<=4][elements.0.raw=/^[0-9.]+$/][elements.1.raw=/^[0-9.]+$/][elements.2.raw=/^[0-9.]+$/]",
    message: "Use a theme token (ambientColor / tokenValue), not a literal color.",
  },
];

export default tseslint.config(
  {
    ignores: [
      "dist/",
      "demo-dist/",
      // generated API reference (npm run api-docs) — TypeDoc's own assets
      // are not repo code; generated trees stay out of every gate
      "docs/api/",
      "_pages/",
      "coverage/",
      "target/",
      "benchmarks/",
      "experiments/",
      "bombadil/",
      "**/*.mjs",
      "**/*.cjs",
      "eslint.config.js",
      "vitest.config.ts",
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.ts", "apps/**/*.ts", "tests/**/*.ts"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/switch-exhaustiveness-check": [
        "error",
        { considerDefaultExhaustiveForUnions: true },
      ],
      "@typescript-eslint/no-unnecessary-condition": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
    },
  },
  {
    // Library code holds no module-level mutable state
    // (move-app-state-into-app §5). The only exemptions are the documented
    // carve-outs listed in tools/module-state-baseline.json.
    files: ["src/**/*.ts"],
    processor: moduleStateProcessor,
    rules: {
      "no-restricted-syntax": ["error", ...moduleStateSelectors],
    },
  },
  {
    // Components take colors from the theme (through a look where one
    // exists), never from a literal: a literal has one value for both
    // schemes (add-component-looks D5).
    files: ["src/components/**/*.ts"],
    // Existing literals. Remove an entry when its component is converted;
    // do not add one.
    ignores: ["src/components/hover/hover.ts", "src/components/textarea/textarea.ts"],
    rules: {
      // one rule, one option list: repeat the module-state selectors or
      // this block would replace them
      "no-restricted-syntax": ["error", ...moduleStateSelectors, ...literalColorSelectors],
    },
  },
);
