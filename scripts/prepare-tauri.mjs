/**
 * آماده‌سازی منابع اپ دسکتاپ Tauri:
 * - بیلد standalone نکست
 * - کپی مدل‌های هوش مصنوعی داخل resources/app/.cache/huggingface
 * - کپی کامل وابستگی‌های نیتیو (onnxruntime-node، sharp، transformers)
 * - کپی Node به‌عنوان sidecar با نام target triple
 *
 * خروجی: src-tauri/resources/app و src-tauri/binaries/node-<target-triple>[.exe]
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import path from "node:path";

const root = process.cwd();
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const tauriDir = path.join(root, "src-tauri");
const appDir = path.join(tauriDir, "resources", "app");
const modelsDir = path.join(root, ".cache", "huggingface");
const requiredModels = [
  "Xenova/paraphrase-multilingual-MiniLM-L12-v2",
  "Xenova/nllb-200-distilled-600M",
];

function materializeSymlinks(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const stat = lstatSync(full);
    if (stat.isSymbolicLink()) {
      const target = realpathSync(full);
      const isDir = statSync(target).isDirectory();
      rmSync(full, { recursive: true, force: true });
      if (isDir) cpSync(target, full, { recursive: true });
      else copyFileSync(target, full);
    } else if (stat.isDirectory()) {
      materializeSymlinks(full);
    }
  }
}

function targetTriple() {
  if (process.env.TAURI_TARGET_TRIPLE) return process.env.TAURI_TARGET_TRIPLE;
  const map = {
    "win32-x64": "x86_64-pc-windows-msvc",
    "win32-arm64": "aarch64-pc-windows-msvc",
    "darwin-x64": "x86_64-apple-darwin",
    "darwin-arm64": "aarch64-apple-darwin",
    "linux-x64": "x86_64-unknown-linux-gnu",
    "linux-arm64": "aarch64-unknown-linux-gnu",
  };
  const triple = map[`${process.platform}-${process.arch}`];
  if (!triple) {
    throw new Error(
      `پلتفرم ${process.platform}/${process.arch} پشتیبانی نمی‌شود؛ TAURI_TARGET_TRIPLE را دستی تنظیم کن.`,
    );
  }
  return triple;
}

if (!existsSync(nextBin)) {
  console.error("next پیدا نشد؛ اول npm install را اجرا کن.");
  process.exit(1);
}
const missing = requiredModels.filter(
  (model) => !existsSync(path.join(modelsDir, model)),
);
if (missing.length) {
  console.error(
    `مدل‌ها در .cache/huggingface نیستند:\n  ${missing.join("\n  ")}\nاول npm run ai:warm را اجرا کن.`,
  );
  process.exit(1);
}

console.log("[tauri] building Next.js standalone…");
const build = spawnSync(process.execPath, [nextBin, "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, NEXT_OUTPUT: "standalone" },
});
if (build.status !== 0) process.exit(build.status ?? 1);

const standalone = path.join(root, ".next", "standalone");
if (!existsSync(standalone)) {
  console.error(".next/standalone ساخته نشد.");
  process.exit(1);
}

console.log("[tauri] assembling resources/app…");
rmSync(appDir, { recursive: true, force: true });
mkdirSync(appDir, { recursive: true });
cpSync(standalone, appDir, { recursive: true });
// symlinkهای خارجی باید واقعی شوند تا بسته به مسیر مبدأ وابسته نباشد
materializeSymlinks(appDir);

const staticDir = path.join(root, ".next", "static");
if (existsSync(staticDir)) {
  cpSync(staticDir, path.join(appDir, ".next", "static"), { recursive: true });
}
const publicDir = path.join(root, "public");
if (existsSync(publicDir)) {
  cpSync(publicDir, path.join(appDir, "public"), { recursive: true });
}

console.log("[tauri] copying AI models…");
cpSync(modelsDir, path.join(appDir, ".cache", "huggingface"), {
  recursive: true,
});

console.log("[tauri] copying native dependencies…");
const nativePackages = [
  "@huggingface/transformers",
  "sharp",
  "@img",
  "onnxruntime-node",
  "onnxruntime-common",
];
for (const pkg of nativePackages) {
  const src = path.join(root, "node_modules", pkg);
  const dest = path.join(appDir, "node_modules", pkg);
  if (!existsSync(src)) continue;
  rmSync(dest, { recursive: true, force: true });
  if (pkg === "onnxruntime-node") {
    cpSync(src, dest, {
      recursive: true,
      filter: (file) => {
        const rel = path.relative(src, file).replaceAll("\\", "/");
        // کتابخانه‌های GPU/CUDA لازم نیستند و باعث خطای bundler لینوکس می‌شوند
        if (/^bin\/.*\/libonnxruntime_providers_/.test(rel)) return false;
        if (!rel.startsWith("bin/napi-v6/")) return true;
        const parts = rel.split("/");
        if (parts.length < 3) return true;
        if (parts[2] !== process.platform) return false;
        if (parts.length >= 4 && parts[3] && parts[3] !== process.arch)
          return false;
        return true;
      },
    });
  } else {
    cpSync(src, dest, { recursive: true });
  }
}

const triple = targetTriple();
const nodeExt = process.platform === "win32" ? ".exe" : "";
const binariesDir = path.join(tauriDir, "binaries");
rmSync(binariesDir, { recursive: true, force: true });
mkdirSync(binariesDir, { recursive: true });
const nodeDest = path.join(binariesDir, `node-${triple}${nodeExt}`);
copyFileSync(process.execPath, nodeDest);
try {
  chmodSync(nodeDest, 0o755);
} catch {
  // Windows
}
console.log(
  `[tauri] prepared: resources/app + binaries/node-${triple}${nodeExt}`,
);
