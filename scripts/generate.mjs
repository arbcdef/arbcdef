// Generates assets/card.svg from live GitHub data. Run by the workflow, or locally:
//   GH_TOKEN=xxx node scripts/generate.mjs      (live data)
//   node scripts/generate.mjs --demo            (preview with sample data)
import { writeFileSync, mkdirSync } from "node:fs";

// ---- Edit these -------------------------------------------------------
const CONFIG = {
  login: process.env.GH_LOGIN || "arbcdef",
  firstName: "Arham",
  tagline: "Information Systems student. UI/UX and web.",
  title3: "Dev Log",
  year: Number(process.env.YEAR) || new Date().getUTCFullYear(),
};
// -----------------------------------------------------------------------

const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const DEMO = process.argv.includes("--demo");

const C = { bg: "#0e0e10", lime: "#d4ff3a", pink: "#ff6fb5", lav: "#c8b6ff", orange: "#ff5a1f", blue: "#3340ff", ink: "#111111", white: "#ffffff" };
const NEON = [C.lime, C.pink, C.lav, C.orange, C.blue];
const DISPLAY = "'Arial Black','Helvetica Neue',Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Consolas,'Liberation Mono',monospace";
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const DAYS_PLURAL = ["Sundays","Mondays","Tuesdays","Wednesdays","Thursdays","Fridays","Saturdays"];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": "profile-card" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

async function loadData() {
  if (DEMO) return demoData();
  if (!TOKEN) throw new Error("Missing GH_TOKEN or GITHUB_TOKEN");
  const { year, login } = CONFIG;
  const q = `query($login:String!,$from:DateTime!,$to:DateTime!){
    user(login:$login){
      contributionsCollection(from:$from,to:$to){
        contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } }
      }
      repositories(first:100, ownerAffiliations:OWNER, isFork:false, privacy:PUBLIC){
        totalCount
        nodes{ stargazerCount languages(first:6, orderBy:{field:SIZE,direction:DESC}){ edges{ size node{ name } } } }
      }
    }
  }`;
  const d = await gql(q, { login, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` });
  const u = d.user;
  const days = u.contributionsCollection.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .filter((x) => x.date.startsWith(String(year)))
    .map((x) => ({ date: x.date, count: x.contributionCount }));
  const langs = {};
  let stars = 0;
  for (const r of u.repositories.nodes) {
    stars += r.stargazerCount;
    for (const e of r.languages.edges) langs[e.node.name] = (langs[e.node.name] || 0) + e.size;
  }
  return { days, stars, repos: u.repositories.totalCount, langs };
}

function demoData() {
  const days = [];
  for (let d = new Date(Date.UTC(CONFIG.year, 0, 1)); d.getUTCFullYear() === CONFIG.year; d.setUTCDate(d.getUTCDate() + 1)) {
    const m = d.getUTCMonth(), wd = d.getUTCDay();
    const count = (d.getUTCDate() * 7 + m * 3) % 5 === 0 ? 0 : ((d.getUTCDate() + m) % 4) + (wd === 0 ? 3 : 0) + (m === 4 ? 2 : 0);
    days.push({ date: d.toISOString().slice(0, 10), count });
  }
  return { days, stars: 7, repos: 12, langs: { JavaScript: 5200, HTML: 3100, CSS: 2400, PHP: 900, TypeScript: 400 } };
}

function stats({ days, stars, repos, langs }) {
  const today = new Date().toISOString().slice(0, 10);
  const past = days.filter((d) => d.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const total = past.reduce((s, d) => s + d.count, 0);
  const byMonth = Array(12).fill(0);
  const byDay = Array(7).fill(0);
  let longest = 0, run = 0;
  for (const d of past) {
    byMonth[Number(d.date.slice(5, 7)) - 1] += d.count;
    byDay[new Date(d.date + "T00:00:00Z").getUTCDay()] += d.count;
    run = d.count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  for (let i = past.length - 1; i >= 0; i--) {
    if (past[i].count > 0) current++;
    else if (i === past.length - 1) continue; // today may not have activity yet
    else break;
  }
  const bestMonth = byMonth.indexOf(Math.max(...byMonth));
  const bestDay = byDay.indexOf(Math.max(...byDay));
  const langTotal = Object.values(langs).reduce((a, b) => a + b, 0);
  const topLangs = Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([name, size]) => ({ name, pct: (size / langTotal) * 100 }));
  return { total, byMonth, byDay, longest, current, bestMonth, bestDay, stars, repos, topLangs };
}

function sparkle(x, y, r, fill) {
  return `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="${fill}"/>`;
}

function render(s) {
  const W = 900, H = 1030, L = 36, R = 864, G = 14;
  const login = CONFIG.login.toUpperCase();
  const hasData = s.total > 0;
  const out = [];
  const push = (x) => out.push(x);
  const label = (x, y, t, fill, op = 0.65, size = 16) => `<text x="${x}" y="${y}" font-family="${MONO}" font-size="${size}" letter-spacing="1.5" fill="${fill}" fill-opacity="${op}">${esc(t)}</text>`;
  const sub = (x, y, t, fill, op = 0.65) => label(x, y, t, fill, op, 13);
  const big = (x, y, t, size, fill) => `<text x="${x}" y="${y}" font-family="${DISPLAY}" font-weight="900" font-size="${size}" letter-spacing="-2" fill="${fill}">${esc(t)}</text>`;

  push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(CONFIG.firstName)}'s ${CONFIG.year} GitHub overview">`);
  push(`<rect width="${W}" height="${H}" rx="28" fill="${C.bg}"/>`);

  // progress segments
  for (let i = 0; i < 5; i++) push(`<rect x="${L + i * 168}" y="34" width="156" height="4" rx="2" fill="${i === 0 ? C.white : "#3a3a3f"}"/>`);

  // hero
  push(label(L + 8, 78, `GITHUB · @${login}`, C.lime, 1, 17));
  push(big(L + 6, 156, `${CONFIG.firstName}'s`, 82, C.white));
  push(big(L + 6, 236, String(CONFIG.year), 82, C.lime));
  push(big(L + 6, 316, CONFIG.title3, 82, C.white));
  push(`<text x="${L + 8}" y="360" font-family="${DISPLAY}" font-weight="700" font-size="20" fill="${C.white}">${esc(CONFIG.tagline)}</text>`);
  push(`<circle cx="716" cy="150" r="98" fill="${C.lime}"/>`);
  push(`<rect x="566" y="212" width="90" height="90" rx="22" fill="${C.blue}" transform="rotate(14 611 257)"/>`);
  push(`<path d="M668 376C668 292 736 242 814 242L858 242L858 376Z" fill="${C.pink}"/>`);
  push(sparkle(784, 284, 19, C.white));

  // row 1
  const y1 = 404, h1 = 240;
  const cw = 490;
  push(`<rect x="${L}" y="${y1}" width="${cw}" height="${h1}" rx="26" fill="${C.lime}"/>`);
  push(label(L + 26, y1 + 40, "CONTRIBUTIONS", C.ink));
  push(big(L + 24, y1 + 132, s.total.toLocaleString("en-US"), 104, C.ink));
  const maxM = Math.max(...s.byMonth, 1);
  const slot = (cw - 52) / 12, base = y1 + h1 - 40;
  s.byMonth.forEach((v, i) => {
    const bh = Math.max(5, (v / maxM) * 58);
    const isBest = hasData && i === s.bestMonth;
    push(`<rect x="${L + 26 + i * slot + (slot - 22) / 2}" y="${base - bh}" width="22" height="${bh}" rx="5" fill="${isBest ? C.ink : "#98c615"}"/>`);
    push(`<text x="${L + 26 + i * slot + slot / 2}" y="${base + 20}" text-anchor="middle" font-family="${MONO}" font-size="12" fill="${C.ink}" fill-opacity="0.65">${"JFMAMJJASOND"[i]}</text>`);
  });

  const sx = L + cw + G, sw = R - sx;
  push(`<rect x="${sx}" y="${y1}" width="${sw}" height="${h1}" rx="26" fill="${C.pink}"/>`);
  push(label(sx + 26, y1 + 40, "LONGEST STREAK", C.ink));
  push(big(sx + 24, y1 + 140, String(s.longest), 104, C.ink));
  push(`<text x="${sx + 26}" y="${y1 + 178}" font-family="${DISPLAY}" font-weight="700" font-size="22" fill="${C.ink}">${s.longest === 1 ? "day" : "days"} in a row</text>`);
  push(sub(sx + 26, y1 + h1 - 24, `CURRENT STREAK: ${s.current} ${s.current === 1 ? "DAY" : "DAYS"}`, C.ink, 0.65));

  // row 2
  const y2 = y1 + h1 + G, h2 = 210;
  const w3 = Math.floor((R - L - 2 * G) / 3);
  const xs = [L, L + w3 + G, L + 2 * (w3 + G)];
  const ws = [w3, w3, R - xs[2]];
  push(`<rect x="${xs[0]}" y="${y2}" width="${ws[0]}" height="${h2}" rx="26" fill="${C.lav}"/>`);
  push(label(xs[0] + 24, y2 + 40, "BEST MONTH", C.ink));
  push(big(xs[0] + 22, y2 + 128, hasData ? MONTHS[s.bestMonth].slice(0, 3) : "-", 84, C.ink));
  push(sub(xs[0] + 24, y2 + h2 - 26, `${hasData ? s.byMonth[s.bestMonth] : 0} CONTRIBUTIONS`, C.ink));

  push(`<rect x="${xs[1]}" y="${y2}" width="${ws[1]}" height="${h2}" rx="26" fill="${C.orange}"/>`);
  push(label(xs[1] + 24, y2 + 40, "BEST DAY", C.ink));
  push(big(xs[1] + 22, y2 + 128, hasData ? DAYS[s.bestDay] : "-", 84, C.ink));
  push(sub(xs[1] + 24, y2 + h2 - 26, `${hasData ? s.byDay[s.bestDay] : 0} ON ${hasData ? DAYS_PLURAL[s.bestDay].toUpperCase() : "ANY DAY"}`, C.ink));

  push(`<rect x="${xs[2]}" y="${y2}" width="${ws[2]}" height="${h2}" rx="26" fill="${C.blue}"/>`);
  push(label(xs[2] + 24, y2 + 40, "STARS", C.white, 0.85));
  push(big(xs[2] + 22, y2 + 128, String(s.stars), 84, C.white));
  push(sub(xs[2] + 24, y2 + h2 - 26, `ACROSS ${s.repos} PUBLIC ${s.repos === 1 ? "REPO" : "REPOS"}`, C.white, 0.85));
  push(sparkle(xs[2] + ws[2] - 40, y2 + 46, 18, C.lime));

  // languages
  const y3 = y2 + h2 + 44;
  push(label(L + 8, y3, "TOP LANGUAGES", C.lime, 1, 17));
  const bx = L, bw = R - L, by = y3 + 18;
  push(`<clipPath id="lb"><rect x="${bx}" y="${by}" width="${bw}" height="28" rx="14"/></clipPath>`);
  push(`<rect x="${bx}" y="${by}" width="${bw}" height="28" rx="14" fill="#26262a"/>`);
  if (s.topLangs.length) {
    let x = bx;
    push(`<g clip-path="url(#lb)">`);
    s.topLangs.forEach((l, i) => {
      const w = (l.pct / 100) * bw;
      push(`<rect x="${x.toFixed(1)}" y="${by}" width="${(w + 1).toFixed(1)}" height="28" fill="${NEON[i % 5]}"/>`);
      x += w;
    });
    push(`</g>`);
    const lw = bw / s.topLangs.length;
    s.topLangs.forEach((l, i) => {
      const lx = bx + i * lw;
      push(`<circle cx="${lx + 9}" cy="${by + 62}" r="7" fill="${NEON[i % 5]}"/>`);
      push(`<text x="${lx + 24}" y="${by + 68}" font-family="${DISPLAY}" font-weight="700" font-size="16" fill="${C.white}">${esc(l.name)} <tspan font-family="${MONO}" font-weight="400" fill="#9a9aa2">${l.pct.toFixed(0)}%</tspan></text>`);
    });
  } else {
    push(`<text x="${bx + 8}" y="${by + 68}" font-family="${MONO}" font-size="15" fill="#9a9aa2">No public repositories with code yet.</text>`);
  }
  push(`</svg>`);
  return out.join("\n");
}

const data = await loadData();
const svg = render(stats(data));
mkdirSync("assets", { recursive: true });
writeFileSync("assets/card.svg", svg);
console.log(`assets/card.svg written (${svg.length} bytes)${DEMO ? " [demo data]" : ""}`);
