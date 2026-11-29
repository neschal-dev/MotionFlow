import { existsSync, lstatSync, mkdirSync, symlinkSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "dist", "MotionFlow");

function extensionsFolder() {
  if (process.platform === "win32") return join(process.env.APPDATA, "Adobe", "CEP", "extensions");
  if (process.platform === "darwin") {
    return join(homedir(), "Library", "Application Support", "Adobe", "CEP", "extensions");
  }
  throw new Error("After Effects runs on Windows and macOS only.");
}

if (!existsSync(source)) throw new Error('Run "npm run build" first.');

const folder = extensionsFolder();
const target = join(folder, "MotionFlow");
mkdirSync(folder, { recursive: true });

const current = lstatSync(target, { throwIfNoEntry: false });
if (current) {
  if (!current.isSymbolicLink()) {
    throw new Error(`${target} already exists and is not a link. Remove it yourself, then retry.`);
  }
  unlinkSync(target);
}
symlinkSync(source, target, "junction"); // "junction" needs no admin rights on Windows
console.log(`Linked ${target} -> ${source}`);
