import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * `@ant-design/icons` calls `createContext` when it loads and carries no
 * "use client" of its own, so importing it from a server file passes `tsc`
 * and then fails `next build` ("createContext is not a function").
 */
const clientOnlyImports = {
  rules: {
    "client-only-imports": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          server:
            '"{{source}}" only loads in a client file. Add "use client" here, or move this part into its own "use client" component.',
        },
      },
      create(context) {
        const isClient = context.sourceCode.ast.body.some(
          (node) =>
            node.type === "ExpressionStatement" &&
            node.directive === "use client",
        );

        return {
          ImportDeclaration(node) {
            if (isClient || node.importKind === "type") return;
            if (node.source.value !== "@ant-design/icons") return;
            context.report({
              node,
              messageId: "server",
              data: { source: node.source.value },
            });
          },
        };
      },
    },
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { local: clientOnlyImports },
    rules: { "local/client-only-imports": "error" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
