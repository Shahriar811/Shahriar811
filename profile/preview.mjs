import fs from "node:fs/promises";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(__dirname, "config.json");
const CARDS_DIR = path.join(__dirname, "cards");
const PREVIEW_HTML = path.join(__dirname, "preview.html");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

function buildPreviewHtml(config) {
  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);

  const renderColumn = (mode) => `
    <section class="gh-col gh-${mode}">
      <div class="gh-badge">${mode === "dark" ? "GitHub Dark (#0d1117)" : "GitHub Light (#ffffff)"}</div>
      <div class="gh-readme">
        <img class="full" src="cards/header-${mode}.svg" alt="Header (${mode})" />
        <img class="full" src="cards/about-${mode}.svg" alt="About (${mode})" />
        <img class="full" src="cards/stack-${mode}.svg" alt="Stack (${mode})" />
        <div class="row-2">
          <img src="cards/stats-${mode}.svg" alt="Stats (${mode})" />
          <img src="cards/languages-${mode}.svg" alt="Languages (${mode})" />
        </div>
        <img class="full" src="cards/streak-${mode}.svg" alt="Streak (${mode})" />
        <img class="full" src="cards/projects-heading-${mode}.svg" alt="Projects heading (${mode})" />
        <div class="row-2">
          ${projects
            .slice(0, 2)
            .map(
              (p, i) =>
                `<a href="${p.url}" target="_blank" rel="noreferrer"><img src="cards/project-${i}-${mode}.svg" alt="${p.name}" /></a>`
            )
            .join("")}
        </div>
        <div class="row-2">
          ${projects
            .slice(2, 4)
            .map(
              (p, i) =>
                `<a href="${p.url}" target="_blank" rel="noreferrer"><img src="cards/project-${i + 2}-${mode}.svg" alt="${p.name}" /></a>`
            )
            .join("")}
        </div>
        <div class="row-4">
          ${links
            .map(
              (l, i) =>
                `<a href="${l.url}" target="_blank" rel="noreferrer"><img src="cards/link-${i}-${mode}.svg" alt="${l.name}" /></a>`
            )
            .join("")}
        </div>
        <img class="full" src="cards/footer-${mode}.svg" alt="Footer (${mode})" />
      </div>
    </section>
  `;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${config.fullName} — GitHub Profile Cards Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      background: #0a0a0c;
      color: #f4f4f5;
    }
    header {
      max-width: 1840px;
      margin: 0 auto 20px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 14px;
      border-bottom: 1px solid #27272a;
    }
    h1 { font-size: 16px; margin: 0; }
    .sub { color: #a1a1aa; font-size: 12px; }
    .controls { display: flex; gap: 8px; }
    button {
      background: #18181b;
      color: #f4f4f5;
      border: 1px solid #3f3f46;
      border-radius: 6px;
      padding: 6px 12px;
      font: inherit;
      font-size: 12px;
      cursor: pointer;
    }
    button.active { background: #e1141a; border-color: #e1141a; }
    .grid {
      max-width: 1840px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(460px, 1fr));
      gap: 24px;
    }
    .grid.single { max-width: 944px; grid-template-columns: 1fr; }
    .gh-col {
      border-radius: 12px;
      padding: 20px;
      border: 1px solid #30363d;
    }
    .gh-dark { background: #0d1117; border-color: #30363d; }
    .gh-light { background: #ffffff; border-color: #d0d7de; }
    .gh-badge {
      font-size: 11px;
      font-weight: 700;
      margin-bottom: 14px;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .gh-dark .gh-badge { color: #8b949e; }
    .gh-light .gh-badge { color: #57606a; }
    .gh-readme {
      max-width: 896px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .full { width: 100%; height: auto; display: block; }
    .row-2 {
      display: flex;
      justify-content: space-between;
      gap: 2%;
    }
    .row-2 > img, .row-2 > a { width: 49%; display: block; }
    .row-2 > a img { width: 100%; height: auto; display: block; }
    .row-4 {
      display: flex;
      justify-content: space-between;
      gap: 2.6%;
    }
    .row-4 > a { width: 23%; display: block; }
    .row-4 > a img { width: 100%; height: auto; display: block; }
    .hidden { display: none !important; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>${config.fullName} (@${config.username}) — Profile README Preview</h1>
      <div class="sub">GitHub README width (896px max) · Looping CSS SVG animations · Sample data shown until GitHub Actions runs</div>
    </div>
    <div class="controls">
      <button id="btn-both" class="active">Side by Side</button>
      <button id="btn-dark">Dark Only</button>
      <button id="btn-light">Light Only</button>
      <button id="btn-replay">Replay Animations</button>
    </div>
  </header>
  <main class="grid" id="grid">
    ${renderColumn("dark")}
    ${renderColumn("light")}
  </main>
  <script>
    const grid = document.getElementById("grid");
    const darkCol = document.querySelector(".gh-dark");
    const lightCol = document.querySelector(".gh-light");
    const btns = ["both", "dark", "light"].map(k => [k, document.getElementById("btn-" + k)]);
    function setMode(m) {
      btns.forEach(([k, el]) => el.classList.toggle("active", k === m));
      grid.classList.toggle("single", m !== "both");
      darkCol.classList.toggle("hidden", m === "light");
      lightCol.classList.toggle("hidden", m === "dark");
    }
    btns.forEach(([k, el]) => el.addEventListener("click", () => setMode(k)));
    document.getElementById("btn-replay").addEventListener("click", () => {
      document.querySelectorAll("img").forEach(img => {
        const base = img.getAttribute("src").split("?")[0];
        img.setAttribute("src", base + "?t=" + Date.now());
      });
    });
  </script>
</body>
</html>
`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
  const html = buildPreviewHtml(config);
  await fs.writeFile(PREVIEW_HTML, html, "utf8");
  console.log(`Wrote ${path.relative(ROOT, PREVIEW_HTML)}`);

  if (process.argv.includes("--write-only")) return;

  const port = Number(process.env.PORT || 4173);
  const server = http.createServer(async (req, res) => {
    const reqUrl = (req.url || "/").split("?")[0];
    const target =
      reqUrl === "/" ? PREVIEW_HTML : path.join(__dirname, reqUrl.replace(/^\/+/, ""));
    if (!target.startsWith(__dirname)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    try {
      const data = await fs.readFile(target);
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  });

  server.listen(port, "127.0.0.1", () => {
    console.log(`Preview server running at http://127.0.0.1:${port}/`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
