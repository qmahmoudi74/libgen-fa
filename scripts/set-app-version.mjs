/**
 * تنظیم نسخهٔ اپ برای ریلیزهای خودکار (package.json، package-lock، Tauri و Cargo)
 * استفاده: APP_VERSION=1.0.12 node scripts/set-app-version.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const version = (process.env.APP_VERSION || "").trim();
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error("APP_VERSION باید به شکل x.y.z باشد.");
  process.exit(1);
}

function updateJson(relativePath, mutate) {
  const file = path.join(root, relativePath);
  const data = JSON.parse(readFileSync(file, "utf8"));
  mutate(data);
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  console.log(`[version] ${relativePath} -> ${version}`);
}

updateJson("package.json", (pkg) => {
  pkg.version = version;
});
updateJson("package-lock.json", (lock) => {
  lock.version = version;
  if (lock.packages?.[""]) lock.packages[""].version = version;
});
updateJson("src-tauri/tauri.conf.json", (conf) => {
  conf.version = version;
});

const cargoPath = path.join(root, "src-tauri", "Cargo.toml");
let cargo = readFileSync(cargoPath, "utf8");
cargo = cargo.replace(/^version = "[^"]+"/m, `version = "${version}"`);
writeFileSync(cargoPath, cargo, "utf8");
console.log(`[version] src-tauri/Cargo.toml -> ${version}`);
