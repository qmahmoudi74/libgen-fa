import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // کاورها توسط /api/covers پروکسی میشوند؛ <img> ساده عمدی است (همان قاعده در biome.json).
  {
    files: ["src/components/ResultsList.tsx", "src/components/CoverImage.tsx"],
    rules: { "@next/next/no-img-element": "off" },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "src-tauri/**",
    "next-env.d.ts",
  ]),
]);
