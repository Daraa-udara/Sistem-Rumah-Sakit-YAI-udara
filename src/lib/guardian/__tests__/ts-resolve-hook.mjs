import { registerHooks } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = process.cwd();

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = path.join(ROOT, "src", specifier.slice(2));
      for (const ext of ["", ".ts", ".tsx"]) {
        if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) {
          return { url: pathToFileURL(base + ext).href, shortCircuit: true };
        }
      }
    }
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL) {
      const dir = path.dirname(fileURLToPath(context.parentURL));
      const base = path.resolve(dir, specifier);
      for (const ext of ["", ".ts", ".tsx"]) {
        if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) {
          return { url: pathToFileURL(base + ext).href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
});
