// eslint.config.js — flat config (tambor-ip9)
// Scope mirrors tsconfig include (src/**, tests/**, vitest.config.ts);
// dist/, demo-dist/, and scripts are ignored (no tsconfig coverage).
// The three rules from the chat-773745b6 audit: no-floating-promises,
// switch-exhaustiveness-check, no-unnecessary-condition. The Node/Elem
// unions are exactly where exhaustiveness pays.
import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "dist/",
      "demo-dist/",
      "_pages/",
      "coverage/",
      "target/",
      "benchmarks/",
      "experiments/",
      "bombadil/",
      "**/*.mjs",
      "eslint.config.js",
      "vitest.config.ts",
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.ts", "tests/**/*.ts"],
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
    // Components take colors from the theme (through a look where one
    // exists), never from a literal: a literal has one value for both
    // schemes (add-component-looks D5).
    files: ["src/components/**/*.ts"],
    // Existing literals. Remove an entry when its component is converted;
    // do not add one.
    ignores: ["src/components/hover/hover.ts", "src/components/textarea/textarea.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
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
      ],
    },
  },
);
