import { cpSync, readdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(root, "dist/MotionFlow");

/** Turns the Vite output into a folder that CEP can load. */
export function cepBuild() {
  return {
    name: "motionflow-cep-build",
    apply: "build",

    buildStart() {
      // Rebuild in watch mode when extension files change.
      for (const file of readdirSync(resolve(root, "host"))) {
        this.addWatchFile(resolve(root, "host", file));
      }
      this.addWatchFile(resolve(root, "CSXS/manifest.xml"));
    },

    // CEP loads the panel from file://, so use a classic deferred script.
    transformIndexHtml: {
      order: "post",
      handler(html) {
        return html
          .replace(/<script type="module" crossorigin/g, '<script defer')
          .replace("<script defer", '<script defer src="./vendor/CSInterface.js"></script>\n    <script defer');
      },
    },

    closeBundle() {
      for (const folder of ["CSXS", "host"]) {
        rmSync(resolve(out, folder), { recursive: true, force: true });
        cpSync(resolve(root, folder), resolve(out, folder), { recursive: true });
      }
      cpSync(resolve(root, ".debug"), resolve(out, ".debug"));
      cpSync(resolve(root, "vendor"), resolve(out, "client/vendor"), { recursive: true });
    },
  };
}
