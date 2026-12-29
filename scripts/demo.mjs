import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
const cssDir = "dist/client/_next/static/css";
const logo =
  "data:image/svg+xml;base64," +
  fs.readFileSync("public/logo.svg").toString("base64");
const css = fs
  .readdirSync(cssDir)
  .filter((n) => n.endsWith(".css"))
  .map((n) => fs.readFileSync(path.join(cssDir, n), "utf8"))
  .join("\n")
  .replaceAll("/logo.svg", logo);
const js = (
  await build({
    stdin: {
      contents:
        "import {createRoot} from 'react-dom/client';import {FornadaApp} from './components/fornada-app';createRoot(document.getElementById('app')).render(<FornadaApp user={null} demo/>);",
      resolveDir: process.cwd(),
      loader: "tsx",
    },
    jsx: "automatic",
    bundle: true,
    write: false,
    minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
  })
).outputFiles[0].text;
fs.mkdirSync("outputs", { recursive: true });
fs.writeFileSync(
  "outputs/Fornada-Demo.html",
  `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data:;connect-src 'none';form-action 'none'"><title>Fornada • Demonstração</title><style>${css}</style></head><body><div id="app"></div><script>${js.replace(/<\/script/gi, "<\\/script")}</script></body></html>`,
);
