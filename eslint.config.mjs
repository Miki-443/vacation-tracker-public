import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [
      "node_modules/**",
      "**/node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "**/build/**",
      "public/figma/**",
      "public/figma-mobile/**",
      "next-env.d.ts",
    ],
  },
  {
    files: ["(pages)/_document.tsx"],
    rules: {
      "@next/next/no-document-import-in-page": "off",
    },
  },
];

export default eslintConfig;
