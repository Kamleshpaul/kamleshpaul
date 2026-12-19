// Builds assets/activity-light.svg and assets/activity-dark.svg from the public
// GitHub contributions calendar, styled like kamleshpaul.com. No dependencies.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const USER = process.env.GH_USER || "kamleshpaul";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const html = await (await fetch(`https://github.com/users/${USER}/contributions`, {
  headers: { "User-Agent": "profile-readme-activity" },
})).text();

// tooltips: for="contribution-day-component-W-D" -> "14 contributions on ..."
const counts = {};
for (const m of html.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
  const n = m[2].match(/^([\d,]+) contribution/);
  counts[m[1]] = n ? Number(n[1].replace(/,/g, "")) : 0;
}
const days = [];
for (const m of html.matchAll(/<td[^>]*ContributionCalendar-day[^>]*>/g)) {
  const td = m[0];
  const date = td.match(/data-date="([^"]+)"/)?.[1];
  const id = td.match(/id="([^"]+)"/)?.[1];
  const level = Number(td.match(/data-level="(\d)"/)?.[1] ?? 0);
  if (!date) continue;
  days.push({ date, level, count: counts[id] ?? 0 });
}
if (days.length < 300) throw new Error(`Only parsed ${days.length} days; GitHub markup may have changed.`);
days.sort((a, b) => a.date.localeCompare(b.date));

// ---- stats
const total = days.reduce((s, d) => s + d.count, 0);
const active = days.filter((d) => d.count > 0).length;
let longest = 0, run = 0;
for (const d of days) { run = d.count > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
let current = 0;
for (let i = days.length - 1; i >= 0; i--) {
  if (days[i].count > 0) current++;
  else if (i === days.length - 1) continue; // today not counted yet
  else break;
}
const best = days.reduce((a, b) => (b.count > a.count ? b : a), days[0]);
const fmt = (n) => n.toLocaleString("en-US");
const fmtDate = (s) => new Date(s + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

// ---- layout
const THEMES = {
  light: { bg: "#FCFCF9", fg: "#151916", muted: "#6B716C", accent: "#047857", rule: "#E4E7E1",
           lv: ["#ECEEE8", "#A7E3C8", "#5CC49B", "#12976B", "#047857"] },
  dark:  { bg: "#101412", fg: "#F3F6F2", muted: "#9BA39D", accent: "#34D399", rule: "#232925",
           lv: ["#1C221F", "#0E4D3A", "#13795A", "#23B07F", "#34D399"] },
};
const W = 1280, PAD = 64, CELL = 15, GAP = 5, STEP = CELL + GAP;
const GRID_Y = 296;
const font = readFileSync(join(root, "scripts", "inter-latin.woff2")).toString("base64");

// columns = weeks starting Sunday
const first = new Date(days[0].date + "T00:00:00Z");
const offset = first.getUTCDay();
const cells = days.map((d, i) => ({ ...d, col: Math.floor((i + offset) / 7), row: (i + offset) % 7 }));
const cols = cells[cells.length - 1].col + 1;
const gridW = cols * STEP - GAP;
const gx = PAD + Math.max(0, (W - 2 * PAD - gridW) / 2);
const H = GRID_Y + 7 * STEP + 70;

const months = [];
let lastMonth = -1;
for (const c of cells) {
  const m = new Date(c.date + "T00:00:00Z").getUTCMonth();
  if (c.row === 0 && m !== lastMonth) {
    if (c.col < cols - 2) months.push({ col: c.col, label: new Date(c.date + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }) });
    lastMonth = m;
  }
}

function stat(x, label, value, sub, c) {
  return `<text x="${x}" y="150" class="mono" font-size="13" letter-spacing="2.4" fill="${c.muted}">${label}</text>
    <text x="${x}" y="192" class="sans" font-size="34" font-weight="750" letter-spacing="-1" fill="${c.fg}">${value}</text>
    <text x="${x}" y="216" class="sans" font-size="15" fill="${c.muted}">${sub}</text>`;
}

function svg(t) {
  const c = THEMES[t];
  const rects = cells.map((d) =>
    `<rect x="${gx + d.col * STEP}" y="${GRID_Y + d.row * STEP}" width="${CELL}" height="${CELL}" rx="3.5" fill="${c.lv[d.level]}"><title>${d.count} on ${fmtDate(d.date)}</title></rect>`
  ).join("");
  const monthText = months.map((m) => `<text x="${gx + m.col * STEP}" y="${GRID_Y - 14}" font-size="14" fill="${c.muted}">${m.label}</text>`).join("");
  const legendX = gx + gridW - (5 * STEP - GAP);
  const legend = c.lv.map((col, i) => `<rect x="${legendX + i * STEP}" y="${H - 44}" width="${CELL}" height="${CELL}" rx="3.5" fill="${col}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${fmt(total)} GitHub contributions in the last year. Current streak ${current} days, longest streak ${longest} days.">
  <defs><style>
    @font-face { font-family: "InterK"; font-weight: 100 900; src: url(data:font/woff2;base64,${font}) format("woff2"); }
    .sans, text { font-family: "InterK", Inter, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    .caret { animation: blink 1.1s steps(1) infinite; }
    @keyframes blink { 50% { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
  </style></defs>
  <rect width="${W}" height="${H}" rx="20" fill="${c.bg}"/>
  <text x="${PAD}" y="72" class="mono" font-size="16" font-weight="700" fill="${c.accent}">&gt;<tspan class="caret">_</tspan></text>
  <text x="${PAD + 36}" y="72" class="mono" font-size="15" letter-spacing="3" fill="${c.accent}">ACTIVITY · LAST 12 MONTHS</text>
  <text x="${PAD - 3}" y="192" class="sans" font-size="76" font-weight="780" letter-spacing="-3" fill="${c.fg}">${fmt(total)}<tspan fill="${c.accent}">.</tspan></text>
  <text x="${PAD}" y="216" class="sans" font-size="15" fill="${c.muted}">contributions on GitHub</text>
  <line x1="${W - PAD - 660}" y1="132" x2="${W - PAD - 660}" y2="222" stroke="${c.rule}" stroke-width="2"/>
  ${stat(W - PAD - 630, "CURRENT STREAK", `${current} ${current === 1 ? "day" : "days"}`, current ? "and counting" : "time to ship", c)}
  ${stat(W - PAD - 420, "LONGEST STREAK", `${longest} days`, "in the last year", c)}
  ${stat(W - PAD - 210, "BEST DAY", fmt(best.count), fmtDate(best.date), c)}
  ${monthText}
  ${rects}
  <text x="${gx}" y="${H - 32}" font-size="14" fill="${c.muted}">${active} active days</text>
  <text x="${legendX - 12}" y="${H - 32}" font-size="14" text-anchor="end" fill="${c.muted}">Less</text>
  ${legend}
  <text x="${legendX + 5 * STEP + 7}" y="${H - 32}" font-size="14" fill="${c.muted}">More</text>
</svg>
`;
}

for (const t of Object.keys(THEMES)) writeFileSync(join(root, "assets", `activity-${t}.svg`), svg(t));
console.log(`total=${total} active=${active} current=${current} longest=${longest} best=${best.count}@${best.date}`);
