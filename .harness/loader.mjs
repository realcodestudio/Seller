// 自定义 ESM loader：把 .ts/.tsx 交给 node 的 type stripping，并映射 react → fake-react
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import path from "node:path";

const FAKE_REACT = pathToFileURL(path.resolve("E:/Sellers/.harness/fake-react.mjs")).href;

const CANDIDATES = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

function resolveFile(target) {
  for (const suffix of CANDIDATES) {
    const candidate = target + suffix;
    if (existsSync(candidate) && !candidate.endsWith("/")) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "react") {
    return { url: FAKE_REACT, shortCircuit: true };
  }
  if (specifier.startsWith("@/")) {
    const found = resolveFile(path.resolve("E:/Sellers/src", specifier.slice(2)));
    if (found) return { url: found, shortCircuit: true };
  }
  if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) {
    const base = path.dirname(fileURLToPath(context.parentURL));
    const found = resolveFile(path.resolve(base, specifier));
    if (found) return { url: found, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
