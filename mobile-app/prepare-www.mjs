import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const wwwDir = path.join(__dirname, "www");

fs.rmSync(wwwDir, { recursive: true, force: true });
fs.mkdirSync(wwwDir, { recursive: true });

const filesToCopy = ["index.html", "descargar.html", "manifest.webmanifest", "sw.js", "version.json"];
const dirsToCopy = ["css", "js", "icons"];

for (const file of filesToCopy) {
  const src = path.join(rootDir, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(wwwDir, file));
  }
}

for (const dir of dirsToCopy) {
  const src = path.join(rootDir, dir);
  if (fs.existsSync(src)) {
    fs.cpSync(src, path.join(wwwDir, dir), { recursive: true });
  }
}

// Stamp current GitHub Actions version & repo automatically for In-App Auto-Updates!
const appVersion = process.env.APP_VERSION || "1.0.0";
const repoSlug = process.env.GITHUB_REPOSITORY || "";
const versionPayload = {
  version: appVersion,
  repo: repoSlug,
  apkName: "KnowSpace-Android.apk",
  builtAt: new Date().toISOString(),
  isNativeBundle: true,
};
fs.writeFileSync(path.join(wwwDir, "version.json"), JSON.stringify(versionPayload, null, 2));
console.log(`Prepared mobile-app/www for KnowSpace v${appVersion} (${repoSlug || "local"})`);
