// Bundle delle pagine web in file HTML autosufficienti.
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const PAGINE = [
  { entry: "src/web/main.ts", shell: "src/web/index.html", out: "docs/index.html" },
  { entry: "src/web/bench.ts", shell: "src/web/bench.html", out: "docs/banco.html" },
];

const banner = `data:image/png;base64,${readFileSync("docs/banner.png").toString("base64")}`;
mkdirSync("docs", { recursive: true });
for (const { entry, shell, out } of PAGINE) {
  const r = await build({
    entryPoints: [entry], bundle: true, write: false, format: "iife",
    external: ["https://cdn.jsdelivr.net/*"], target: "es2020", minify: true,
    loader: { ".md": "text", ".jsonl": "text" }, legalComments: "none",
  });
  const js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
  const html = readFileSync(shell, "utf8").replace("<script>/*APP*/</script>", () => `<script>${js}</script>`).replace("__BANNER__", () => banner);
  writeFileSync(out, html);
  console.log(`${out} ${(html.length / 1024).toFixed(1)} KiB`);
}
