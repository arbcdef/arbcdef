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
  about: "Hi, I'm Arham Hadiyansyah, a 3rd-semester Information Systems student. I design interfaces that are clear and easy to use, then build them as responsive websites.",
  tiles: [
    ["DESIGN", "Clarity, consistency, usability"],
    ["BUILD", "From layout to interaction"],
    ["LEARN", "Something new every semester"],
    ["COLLAB", "Open to feedback and ideas"],
  ],
  skills: [
    ["UI/UX", ["Figma", "Wireframing", "Prototyping"]],
    ["WEB", ["HTML5", "CSS3", "JavaScript"]],
    ["TOOLS", ["Git", "GitHub"]],
  ],
  buttons: ["Email", "LinkedIn", "Instagram"],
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
      followers{ totalCount }
      contributionsCollection(from:$from,to:$to){
        totalCommitContributions
        contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } }
      }
      repositories(first:100, ownerAffiliations:OWNER, isFork:false, privacy:PUBLIC, orderBy:{field:PUSHED_AT,direction:DESC}){
        totalCount
        nodes{
          name description url pushedAt stargazerCount
          primaryLanguage{ name }
          languages(first:6, orderBy:{field:SIZE,direction:DESC}){ edges{ size node{ name } } }
        }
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
  const repoList = u.repositories.nodes
    .filter((r) => r.name.toLowerCase() !== login.toLowerCase())
    .map((r) => ({ name: r.name, description: r.description, stars: r.stargazerCount, lang: r.primaryLanguage ? r.primaryLanguage.name : null, pushedAt: r.pushedAt }));
  return {
    days, stars, langs, repoList,
    repos: u.repositories.totalCount,
    commits: u.contributionsCollection.totalCommitContributions,
    followers: u.followers.totalCount,
  };
}

function demoData() {
  const days = [];
  for (let d = new Date(Date.UTC(CONFIG.year, 0, 1)); d.getUTCFullYear() === CONFIG.year; d.setUTCDate(d.getUTCDate() + 1)) {
    const m = d.getUTCMonth(), wd = d.getUTCDay();
    const count = (d.getUTCDate() * 7 + m * 3) % 5 === 0 ? 0 : ((d.getUTCDate() + m) % 4) + (wd === 0 ? 3 : 0) + (m === 4 ? 2 : 0);
    days.push({ date: d.toISOString().slice(0, 10), count });
  }
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString();
  return {
    days, stars: 7, repos: 12, commits: 412, followers: 9,
    langs: { JavaScript: 5200, HTML: 3100, CSS: 2400, PHP: 900, TypeScript: 400 },
    repoList: [
      { name: "unified-mail", description: "Android and web app to read many Gmail accounts in one realtime inbox.", stars: 3, lang: "JavaScript", pushedAt: ago(2) },
      { name: "portfolio-site", description: "Personal portfolio built with HTML, CSS and a little JavaScript.", stars: 1, lang: "HTML", pushedAt: ago(9) },
      { name: "php-loops-lab", description: null, stars: 0, lang: "PHP", pushedAt: ago(30) },
      { name: "landing-page-ui", description: "Landing page redesign from Figma to responsive code.", stars: 2, lang: "CSS", pushedAt: ago(75) },
    ],
  };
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
  const activeDays = past.filter((d) => d.count > 0).length;
  return { total, byMonth, byDay, longest, current, bestMonth, bestDay, stars, repos, topLangs, activeDays };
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

const SANS = "'Segoe UI','Helvetica Neue',Helvetica,Arial,sans-serif";
const lab = (x, y, t, fill, op = 0.7, size = 14, anchor = "start") => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${MONO}" font-size="${size}" letter-spacing="1.5" fill="${fill}" fill-opacity="${op}">${esc(t)}</text>`;
const bigT = (x, y, t, size, fill) => `<text x="${x}" y="${y}" font-family="${DISPLAY}" font-weight="900" font-size="${size}" letter-spacing="-1.5" fill="${fill}">${esc(t)}</text>`;

function ago(iso) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d < 1) return "today";
  if (d < 30) return `${d}d ago`;
  if (d < 365) return `${Math.floor(d / 30)}mo ago`;
  return `${Math.floor(d / 365)}y ago`;
}

function wrap(text, max, lines) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const out = [];
  let cur = "";
  for (const w of words) {
    if ((cur ? cur + " " + w : w).length > max && cur) {
      out.push(cur);
      cur = w;
      if (out.length === lines) break;
    } else cur = cur ? cur + " " + w : w;
  }
  if (out.length < lines && cur) out.push(cur);
  const res = out.slice(0, lines);
  if (res.join(" ").length < words.join(" ").length) res[res.length - 1] = res[res.length - 1].replace(/[.,;:\s]+$/, "").slice(0, max - 1) + "…";
  return res;
}

function renderActivity(data, s) {
  const W = 900, L = 36, R = 864, G = 14, year = CONFIG.year;
  const today = new Date().toISOString().slice(0, 10);
  const out = [];
  const push = (x) => out.push(x);
  const chips = [
    ["COMMITS", data.commits, C.lime],
    ["ACTIVE DAYS", s.activeDays, C.pink],
    ["REPOSITORIES", data.repos, C.lav],
    ["FOLLOWERS", data.followers, C.orange],
  ];
  const cy = 20, ch = 124, cwid = (R - L - 3 * G) / 4;
  const hy = cy + ch + G, hh = 218, H = hy + hh + 20;
  push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Contribution activity for ${year}">`);
  push(`<rect width="${W}" height="${H}" rx="28" fill="${C.bg}"/>`);
  chips.forEach(([name, val, color], i) => {
    const x = L + i * (cwid + G);
    const txt = Number(val).toLocaleString("en-US");
    push(`<rect x="${x}" y="${cy}" width="${cwid}" height="${ch}" rx="24" fill="${color}"/>`);
    push(lab(x + 22, cy + 38, name, C.ink, 0.65, 14));
    push(bigT(x + 20, cy + 98, txt, txt.length > 4 ? 44 : 56, C.ink));
  });

  push(`<rect x="${L}" y="${hy}" width="${R - L}" height="${hh}" rx="26" fill="#161618"/>`);
  push(lab(L + 26, hy + 40, `CONTRIBUTIONS IN ${year}`, C.lime, 1, 15));
  const gx = L + 26, gy = hy + 78, pitch = (R - L - 52) / 53, cell = pitch - 2.8;
  const jan1 = Date.parse(`${year}-01-01T00:00:00Z`);
  const offset = new Date(jan1).getUTCDay();
  const max = Math.max(...data.days.map((d) => d.count), 1);
  const shades = ["#2a2a2e", "#4a5f10", "#7fa616", "#aee01f", C.lime];
  const monthSeen = new Set();
  for (const d of data.days) {
    const idx = Math.round((Date.parse(d.date + "T00:00:00Z") - jan1) / 86400000) + offset;
    const col = Math.floor(idx / 7), row = idx % 7;
    const c = d.count;
    const lvl = c === 0 ? 0 : c <= max * 0.25 ? 1 : c <= max * 0.5 ? 2 : c <= max * 0.75 ? 3 : 4;
    const fill = d.date > today ? "#1b1b1e" : shades[lvl];
    push(`<rect x="${(gx + col * pitch).toFixed(1)}" y="${(gy + row * pitch).toFixed(1)}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}" rx="3" fill="${fill}"/>`);
    const m = Number(d.date.slice(5, 7)) - 1;
    if (!monthSeen.has(m) && d.date.slice(8, 10) <= "07") {
      monthSeen.add(m);
      push(lab((gx + col * pitch).toFixed(1), hy + 66, MONTHS[m].slice(0, 3), "#9a9aa2", 1, 12));
    }
  }
  const ly = hy + hh - 24;
  push(lab(R - 26, ly + 4, "MORE", "#9a9aa2", 1, 12, "end"));
  shades.forEach((c, i) => push(`<rect x="${R - 26 - 52 - (5 - i) * 18}" y="${ly - 8}" width="13" height="13" rx="3" fill="${c}"/>`));
  push(lab(R - 26 - 52 - 5 * 18 - 8, ly + 4, "LESS", "#9a9aa2", 1, 12, "end"));
  push(`</svg>`);
  return out.join("\n");
}

function renderRepos(data) {
  const W = 900, L = 36, R = 864, G = 14, cw = (R - L - G) / 2, ch = 158;
  const repos = data.repoList.slice(0, 4);
  const rows = Math.max(1, Math.ceil(repos.length / 2));
  const H = 60 + rows * (ch + G) + 6;
  const out = [];
  const push = (x) => out.push(x);
  push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Latest projects">`);
  push(`<rect width="${W}" height="${H}" rx="28" fill="${C.bg}"/>`);
  push(lab(L + 8, 42, "LATEST PROJECTS", C.lime, 1, 17));
  if (!repos.length) push(lab(L + 8, 90, "No public projects yet.", "#9a9aa2", 1, 15));
  repos.forEach((r, i) => {
    const x = L + (i % 2) * (cw + G), y = 60 + Math.floor(i / 2) * (ch + G), color = NEON[i % 5];
    push(`<rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="24" fill="#17171a"/>`);
    push(`<rect x="${x + 24}" y="${y + 22}" width="34" height="5" rx="2.5" fill="${color}"/>`);
    const size = Math.max(16, Math.min(26, 350 / (r.name.length * 0.7)));
    push(`<text x="${x + 24}" y="${y + 60}" font-family="${DISPLAY}" font-weight="900" font-size="${size.toFixed(1)}" letter-spacing="-0.5" fill="${color}">${esc(r.name)}</text>`);
    if (r.description) {
      wrap(r.description, 46, 2).forEach((line, k) => push(`<text x="${x + 24}" y="${y + 88 + k * 20}" font-family="${SANS}" font-size="15" fill="#c9c9cf">${esc(line)}</text>`));
    } else {
      push(`<text x="${x + 24}" y="${y + 88}" font-family="${SANS}" font-size="15" font-style="italic" fill="#6f6f78">No description yet.</text>`);
    }
    const fy = y + ch - 22;
    let fx = x + 24;
    if (r.lang) {
      push(`<circle cx="${fx + 6}" cy="${fy - 4}" r="6" fill="${color}"/>`);
      push(lab(fx + 18, fy, r.lang, C.white, 0.85, 13));
      fx += 34 + r.lang.length * 9.4;
    }
    push(lab(fx, fy, `★ ${r.stars}`, C.white, 0.85, 13));
    push(lab(x + cw - 24, fy, ago(r.pushedAt), "#9a9aa2", 1, 13, "end"));
  });
  push(`</svg>`);
  return out.join("\n");
}

function renderAbout() {
  const W = 900, L = 36, R = 864, G = 14;
  const para = wrap(CONFIG.about, 52, 4);
  const y0 = 20, h1 = 76 + para.length * 34 + 8;
  const ty = y0 + h1 + G, th = 156, H = ty + th + 20;
  const out = [];
  const push = (x) => out.push(x);
  push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="About me">`);
  push(`<rect width="${W}" height="${H}" rx="28" fill="${C.bg}"/>`);
  push(`<clipPath id="ab"><rect x="${L}" y="${y0}" width="${R - L}" height="${h1}" rx="26"/></clipPath>`);
  push(`<rect x="${L}" y="${y0}" width="${R - L}" height="${h1}" rx="26" fill="#161618"/>`);
  push(`<g clip-path="url(#ab)">`);
  push(`<circle cx="${R - 70}" cy="${y0 + 62}" r="50" fill="${C.lime}"/>`);
  push(`<rect x="${R - 140}" y="${y0 + h1 - 70}" width="52" height="52" rx="13" fill="${C.blue}" transform="rotate(14 ${R - 114} ${y0 + h1 - 44})"/>`);
  push(`</g>`);
  push(lab(L + 26, y0 + 42, "ABOUT ME", C.lime, 1, 16));
  para.forEach((line, i) => push(`<text x="${L + 26}" y="${y0 + 90 + i * 34}" font-family="${SANS}" font-weight="600" font-size="24" fill="${C.white}">${esc(line)}</text>`));

  const tw = (R - L - 3 * G) / 4;
  CONFIG.tiles.forEach(([name, text], i) => {
    const x = L + i * (tw + G), color = NEON[i % 5];
    push(`<rect x="${x}" y="${ty}" width="${tw}" height="${th}" rx="24" fill="${color}"/>`);
    push(lab(x + 22, ty + 40, name, C.ink, 0.65, 14));
    wrap(text, 14, 3).forEach((line, k) => push(`<text x="${x + 22}" y="${ty + 80 + k * 26}" font-family="${SANS}" font-weight="800" font-size="20" fill="${C.ink}">${esc(line)}</text>`));
  });
  push(`</svg>`);
  return out.join("\n");
}

function renderSkills() {
  const W = 900, L = 36, R = 864;
  const rowH = 72, y0 = 20, h = 70 + CONFIG.skills.length * rowH, H = y0 + h + 20;
  const out = [];
  const push = (x) => out.push(x);
  push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Skills">`);
  push(`<rect width="${W}" height="${H}" rx="28" fill="${C.bg}"/>`);
  push(`<rect x="${L}" y="${y0}" width="${R - L}" height="${h}" rx="26" fill="#161618"/>`);
  push(lab(L + 26, y0 + 42, "SKILLS", C.lime, 1, 16));
  CONFIG.skills.forEach(([group, items], gi) => {
    const ry = y0 + 66 + gi * rowH, color = NEON[(gi + 1) % 5];
    push(lab(L + 26, ry + 36, group, "#9a9aa2", 1, 14));
    let x = L + 150;
    for (const it of items) {
      const w = Math.round(it.length * 10.6 + 44);
      push(`<rect x="${x}" y="${ry + 6}" width="${w}" height="44" rx="22" fill="${color}"/>`);
      push(`<text x="${x + w / 2}" y="${ry + 34}" text-anchor="middle" font-family="${SANS}" font-weight="800" font-size="18" fill="${C.ink}">${esc(it)}</text>`);
      x += w + 10;
    }
  });
  push(`</svg>`);
  return out.join("\n");
}

function renderPill(text, color) {
  const w = Math.round(text.length * 13 + 72), h = 56;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(text)}">
<rect width="${w}" height="${h}" rx="28" fill="${color}"/>
<text x="${w / 2}" y="35" text-anchor="middle" font-family="${DISPLAY}" font-weight="900" font-size="19" letter-spacing="-0.3" fill="${C.ink}">${esc(text)}</text>
</svg>`;
}

const data = await loadData();
const st = stats(data);
mkdirSync("assets", { recursive: true });
writeFileSync("assets/card.svg", render(st));
writeFileSync("assets/activity.svg", renderActivity(data, st));
writeFileSync("assets/repos.svg", renderRepos(data));
writeFileSync("assets/about.svg", renderAbout());
writeFileSync("assets/skills.svg", renderSkills());
CONFIG.buttons.forEach((b, i) => writeFileSync(`assets/btn-${b.toLowerCase()}.svg`, renderPill(b, [C.lime, C.pink, C.lav, C.orange][i % 4])));
console.log(`assets/*.svg written${DEMO ? " [demo data]" : ""}`);
