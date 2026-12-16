// Renders assets/stats-s1.svg: a neon GitHub stats dashboard, refreshed daily by .github/workflows/stats.yml.
// Usage:  GH_TOKEN=... node scripts/stats.mjs            (live data, used by the workflow)
//         node scripts/stats.mjs --sample [--static]     (stand-in data, for previews)
import { writeFile, readFile } from 'node:fs/promises';

const LOGIN = process.env.STATS_LOGIN || 'Aadharbindal';
const OUT = process.env.STATS_OUT || new URL('../assets/stats-s1.svg', import.meta.url);
const args = new Set(process.argv.slice(2));
const STATIC = args.has('--static');

// ---------- data ----------
const QUERY = `query($login:String!){ user(login:$login){
  followers{ totalCount }
  repositories(ownerAffiliations:OWNER, isFork:false, first:100, orderBy:{field:STARGAZERS, direction:DESC}){
    totalCount
    nodes{ stargazerCount forkCount languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name } } } }
  }
  pullRequests(first:1){ totalCount }
  merged: pullRequests(first:1, states:MERGED){ totalCount }
  contributionsCollection{
    totalCommitContributions totalPullRequestContributions totalPullRequestReviewContributions
    totalIssueContributions restrictedContributionsCount
    contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } }
  }
}}`;

async function live() {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!token) throw new Error('Set GH_TOKEN (or run with --sample).');
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'stats-svg' },
    body: JSON.stringify({ query: QUERY, variables: { login: LOGIN } }),
  });
  const j = await res.json();
  if (!res.ok || j.errors) throw new Error(JSON.stringify(j.errors || j));
  const u = j.data.user, cc = u.contributionsCollection;
  const langBytes = new Map();
  for (const r of u.repositories.nodes)
    for (const e of r.languages.edges) langBytes.set(e.node.name, (langBytes.get(e.node.name) || 0) + e.size);
  return {
    days: cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, n: d.contributionCount }))),
    total: cc.contributionCalendar.totalContributions,
    commits: cc.totalCommitContributions + cc.restrictedContributionsCount,
    prs: cc.totalPullRequestContributions,
    reviews: cc.totalPullRequestReviewContributions,
    issues: cc.totalIssueContributions,
    mergedAll: u.merged.totalCount, prsAll: u.pullRequests.totalCount,
    stars: u.repositories.nodes.reduce((s, r) => s + r.stargazerCount, 0),
    repos: u.repositories.totalCount, followers: u.followers.totalCount,
    langs: [...langBytes].map(([name, bytes]) => ({ name, bytes })).sort((a, b) => b.bytes - a.bytes),
  };
}

function sample() {
  // Stand-in numbers for previewing the design only. The workflow replaces them with real data.
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const end = new Date(Date.UTC(2026, 11, 15));
  const start = new Date(end); start.setUTCDate(start.getUTCDate() - 364 - start.getUTCDay());
  const days = [];
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const wk = d.getUTCDay() % 6 === 0 ? 0.45 : 1, season = 0.55 + 0.45 * Math.sin(d.getTime() / 4e9);
    const r = rnd(); days.push({ date: d.toISOString().slice(0, 10), n: r < 0.28 * wk * season ? 0 : Math.floor(rnd() * 9 * wk * season) });
  }
  const total = days.reduce((s, d) => s + d.n, 0);
  return { days, total, commits: Math.round(total * 0.82), prs: 38, reviews: 14, issues: 11, mergedAll: 41, prsAll: 47,
    stars: 11, repos: 18, followers: 26,
    langs: [['TypeScript', 41], ['JavaScript', 24], ['Python', 14], ['C++', 9], ['CSS', 7], ['Shell', 5]].map(([name, bytes]) => ({ name, bytes })) };
}

// ---------- helpers ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (n) => n.toLocaleString('en-US');
const r1 = (n) => Math.round(n * 10) / 10;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const longDate = (iso) => { const d = new Date(iso + 'T00:00:00Z'); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const anim = (cls, delay) => (STATIC ? '' : ` class="${cls}" style="animation-delay:${r1(delay)}s"`);

function streaks(days) {
  let longest = 0, run = 0;
  for (const d of days) { run = d.n > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  let i = days.length - 1; if (i >= 0 && days[i].n === 0) i--; // today not over yet
  let current = 0; while (i >= 0 && days[i].n > 0) { current++; i--; }
  return { current, longest };
}

// ---------- fonts (Inter, subset to the glyphs this card uses; SIL OFL, see scripts/fonts/OFL.txt) ----------
const FONT_WEIGHTS = [500, 700, 800];
const fontFaces = (await Promise.all(FONT_WEIGHTS.map(async (w) => {
  try {
    const b64 = (await readFile(new URL(`./fonts/inter-${w}.woff2`, import.meta.url))).toString('base64');
    return `@font-face{font-family:'InterStats';font-weight:${w};src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
  } catch { return ''; }
}))).join('\n');

// ---------- icons (24-unit grid) ----------
const ICON = {
  trophy: (c) => `<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" fill="${c}" fill-opacity="0.85" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>`,
  calendar: (c) => `<rect x="3" y="4" width="18" height="18" rx="3" fill="${c}" fill-opacity="0.12" stroke="${c}" stroke-width="2"/><path d="M16 2v4M8 2v4M3 10h18" stroke="${c}" stroke-width="2" stroke-linecap="round"/><g fill="${c}"><rect x="6.5" y="13" width="3" height="2.6" rx=".6"/><rect x="10.5" y="13" width="3" height="2.6" rx=".6"/><rect x="14.5" y="13" width="3" height="2.6" rx=".6"/><rect x="6.5" y="17" width="3" height="2.6" rx=".6"/><rect x="10.5" y="17" width="3" height="2.6" rx=".6"/></g>`,
  merge: (c) => `<g fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M6 9v6M6 9a9 9 0 0 0 9 9"/></g>`,
  star: (c) => `<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill="${c}" stroke="${c}" stroke-width="1.2" stroke-linejoin="round"/>`,
  bars: (c) => `<g fill="${c}"><rect x="3" y="12" width="4.6" height="10" rx="1.6"/><rect x="9.7" y="7" width="4.6" height="15" rx="1.6"/><rect x="16.4" y="2" width="4.6" height="20" rx="1.6"/></g>`,
  code: (c) => `<path d="m15 18 6-6-6-6M9 6l-6 6 6 6" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  flame: () => `<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z" fill="url(#flame)"/>`,
  arrowUp: (c) => `<path d="M12 20V5M5 12l7-7 7 7" fill="none" stroke="${c}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  calSmall: (c) => `<rect x="3" y="4" width="18" height="18" rx="3" fill="none" stroke="${c}" stroke-width="2"/><path d="M16 2v4M8 2v4M3 10h18" stroke="${c}" stroke-width="2" stroke-linecap="round"/><rect x="7" y="13.5" width="4" height="4" rx="1" fill="${c}"/>`,
};
const icon = (name, x, y, size, color) => `<g transform="translate(${r1(x)},${r1(y)}) scale(${r1(size / 24 * 100) / 100})">${ICON[name](color)}</g>`;
// GitHub mark (Octicons, MIT)
const GH_MARK = 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z';

// ---------- small data helpers for the card visuals ----------
function series(days) {
  const monthly = new Map();
  for (const d of days) { const k = d.date.slice(0, 7); monthly.set(k, (monthly.get(k) || 0) + d.n); }
  const last30 = days.slice(-30).map((d) => d.n);
  const smooth30 = last30.map((_, i, a) => { const w = a.slice(Math.max(0, i - 2), i + 3); return w.reduce((x, y) => x + y, 0) / w.length; }).filter((_, i) => i % 2 === 0);
  const weekly = [];
  for (let i = days.length; i > 0 && weekly.length < 16; i -= 7) weekly.unshift(days.slice(Math.max(0, i - 7), i).reduce((s, d) => s + d.n, 0));
  const weeklySmooth = weekly.map((_, i, a) => { const w = a.slice(Math.max(0, i - 1), i + 2); return w.reduce((x, y) => x + y, 0) / w.length; });
  return { monthly: [...monthly.values()].slice(-12), daily: smooth30, weekly: weeklySmooth };
}
function curve(pts) {
  let d = `M${r1(pts[0][0])},${r1(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${r1(p1[0] + (p2[0] - p0[0]) / 6)},${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)},${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])},${r1(p2[1])}`;
  }
  return d;
}
function heatLevels(days) {
  const nz = days.map((d) => d.n).filter((n) => n > 0).sort((a, b) => a - b);
  const q = (f) => nz[Math.min(nz.length - 1, Math.floor(f * nz.length))] ?? 0;
  const [a, b, c] = [q(0.25), q(0.5), q(0.75)];
  return (n) => (n === 0 ? 0 : n <= a ? 1 : n <= b ? 2 : n <= c ? 3 : 4);
}

// ---------- render ----------
function render(s) {
  const W = 1200, H = 780;
  const st = streaks(s.days);
  const busiest = s.days.reduce((a, d) => (d.n > a.n ? d : a), { n: -1 });
  const updated = longDate(s.days.at(-1).date);
  const sr = series(s.days);
  const out = [];
  const p = (x) => out.push(x);
  const FG = '#F1F5F9', SUB = '#CBD5E1', DIM = '#94A3B8';

  p(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="GitHub stats for ${esc(LOGIN)}: ${fmt(s.total)} contributions in the last year, ${st.current}-day current streak, ${fmt(s.mergedAll)} pull requests merged, ${fmt(s.stars)} stars.">`);
  p(`<defs>
<linearGradient id="stats" gradientUnits="userSpaceOnUse" x1="350" y1="0" x2="475" y2="0"><stop offset="0" stop-color="#22D3EE"/><stop offset="0.55" stop-color="#3B82F6"/><stop offset="1" stop-color="#A855F7"/></linearGradient>
<linearGradient id="bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1D4ED8"/><stop offset="1" stop-color="#22D3EE"/></linearGradient>
<linearGradient id="iconBlue" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#2563EB"/><stop offset="1" stop-color="#22D3EE"/></linearGradient>
<linearGradient id="flame" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#F97316"/><stop offset="1" stop-color="#FACC15"/></linearGradient>
<linearGradient id="panel" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#0D1B3D"/><stop offset="1" stop-color="#08112A"/></linearGradient>
<radialGradient id="bgGlow" cx="0.5" cy="0.45" r="0.7"><stop offset="0" stop-color="#1E3A8A" stop-opacity="0.28"/><stop offset="1" stop-color="#050A18" stop-opacity="0"/></radialGradient>
<radialGradient id="gold" cx="1" cy="1" r="0.9"><stop offset="0" stop-color="#F59E0B" stop-opacity="0.45"/><stop offset="0.6" stop-color="#F59E0B" stop-opacity="0.08"/><stop offset="1" stop-color="#F59E0B" stop-opacity="0"/></radialGradient>
<filter id="blur6" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
<filter id="blur3" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
<clipPath id="c"><rect width="${W}" height="${H}" rx="20"/></clipPath>
</defs><style>
${fontFaces}
text { font-family:'InterStats',Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif; font-kerning:normal; }
.num { font-variant-numeric:tabular-nums; }
@keyframes popIn { 0% { opacity:0; transform:translateY(8px) scale(.97); } 100% { opacity:1; transform:none; } }
@keyframes riseIn { 0% { opacity:0; transform:translateY(8px); } 100% { opacity:1; transform:none; } }
@keyframes grow { 0% { transform:scaleX(0); } 100% { transform:scaleX(1); } }
@keyframes fadeIn { 0% { opacity:0; } 100% { opacity:1; } }
@keyframes draw { 0% { stroke-dashoffset:1; } 100% { stroke-dashoffset:0; } }
@keyframes breathe { 0%,100% { opacity:.25; transform:scale(1); } 50% { opacity:.75; transform:scale(1.8); } }
.pop  { opacity:0; transform-box:fill-box; transform-origin:center; animation:popIn .6s cubic-bezier(.22,1,.36,1) forwards; }
.rise { opacity:0; animation:riseIn .6s cubic-bezier(.22,1,.36,1) forwards; }
.grow { transform-box:fill-box; transform-origin:left center; transform:scaleX(0); animation:grow 1s cubic-bezier(.22,1,.36,1) forwards; }
.fade { opacity:0; animation:fadeIn .5s ease-out forwards; }
.draw { stroke-dasharray:1; stroke-dashoffset:1; animation:draw 1.6s cubic-bezier(.22,1,.36,1) forwards; }
.breathe { transform-box:fill-box; transform-origin:center; animation:breathe 2.4s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .pop,.rise,.fade { opacity:1; animation:none; transform:none; } .grow { transform:none; animation:none; } .draw { stroke-dashoffset:0; animation:none; } .breathe { animation:none; } }
</style>`);
  p(`<g clip-path="url(#c)"><rect width="${W}" height="${H}" fill="#050A18"/><rect width="${W}" height="${H}" fill="url(#bgGlow)"/>`);

  // ---- header ----
  p(`<g${anim('rise', 0)}>`);
  p(`<circle cx="89" cy="60" r="40" fill="#FFFFFF" opacity="0.10" filter="url(#blur6)"/>`);
  p(`<path d="${GH_MARK}" fill="#FFFFFF" transform="translate(53,24) scale(4.5)"/>`);
  p(`<rect x="160" y="31" width="1.5" height="62" fill="#334155"/>`);
  p(`<text x="186" y="66" font-size="40" font-weight="800" letter-spacing="-0.8" fill="${FG}">GITHUB <tspan fill="url(#stats)">STATS</tspan></text>`);
  p(`<text x="187" y="93" font-size="16" fill="${SUB}">Code <tspan fill="${DIM}" dx="4">•</tspan><tspan dx="6">Contribute</tspan> <tspan fill="${DIM}" dx="4">•</tspan><tspan dx="6">Build</tspan></text>`);
  const pillText = `Updated: ${updated}`;
  const pw = Math.round(64 + pillText.length * 7.7), px = W - 38 - pw;
  p(`<rect x="${px}" y="35" width="${pw}" height="38" rx="19" fill="#0A1430" stroke="#1F3A63" stroke-width="1.2"/>`);
  p(`<circle${STATIC ? '' : ' class="breathe"'} cx="${px + 24}" cy="54" r="7" fill="#22C55E" opacity="0.3"/><circle cx="${px + 24}" cy="54" r="6" fill="#22C55E"/>`);
  p(`<text x="${px + 46}" y="59" font-size="15" fill="${FG}">${esc(pillText)}</text></g>`);

  // ---- KPI cards ----
  const kpis = [
    { label: 'CONTRIBUTIONS', val: fmt(s.total), sub: 'In the last 12 months', subIcon: 'arrowUp', subColor: '#22C55E', icon: 'trophy', c: '#A855F7', c2: '#6366F1', tint: '#2A1863', spark: sr.monthly },
    { label: 'CURRENT STREAK', val: `${st.current}`, sub: `day${st.current === 1 ? '' : 's'} · longest ${st.longest}`, subIcon: 'flame', icon: 'calendar', c: '#2DD4BF', c2: '#14B8A6', tint: '#06393A', spark: sr.daily },
    { label: 'MERGED PRS', val: fmt(s.mergedAll), sub: `of ${fmt(s.prsAll)} opened, all time`, icon: 'merge', c: '#3B82F6', c2: '#60A5FA', tint: '#0E2A6B', spark: sr.weekly, nodes: true },
    { label: 'STARS EARNED', val: fmt(s.stars), sub: `${fmt(s.repos)} repos · ${fmt(s.followers)} followers`, subIcon: 'star', subColor: '#FBBF24', icon: 'star', c: '#FBBF24', c2: '#F59E0B', tint: '#33250A', gold: true },
  ];
  const cw = 266, cg = 20, cy = 119, ch = 146;
  kpis.forEach((k, i) => {
    const x = 38 + i * (cw + cg);
    p(`<defs><linearGradient id="k${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${k.tint}"/><stop offset="0.65" stop-color="#0A1228"/><stop offset="1" stop-color="#080F22"/></linearGradient>`);
    p(`<linearGradient id="ka${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${k.c}" stop-opacity="0.45"/><stop offset="1" stop-color="${k.c}" stop-opacity="0"/></linearGradient>`);
    p(`<linearGradient id="kl${i}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${k.c2}"/><stop offset="1" stop-color="${k.c}"/></linearGradient>`);
    p(`<clipPath id="kc${i}"><rect width="${cw}" height="${ch}" rx="18"/></clipPath></defs>`);
    p(`<g transform="translate(${x},${cy})"><g${anim('pop', 0.15 + i * 0.08)}>`);
    p(`<rect width="${cw}" height="${ch}" rx="18" fill="none" stroke="${k.c}" stroke-width="3" opacity="0.55" filter="url(#blur6)"/>`);
    p(`<rect width="${cw}" height="${ch}" rx="18" fill="url(#k${i})"/>`);
    p(`<g clip-path="url(#kc${i})">`);
    if (k.gold) p(`<rect width="${cw}" height="${ch}" fill="url(#gold)"/>`);
    if (k.spark && k.spark.length > 1) {
      const sx0 = cw * 0.58, sx1 = cw + 2, top = 62, bot = ch - 4;
      const mx = Math.max(1, ...k.spark);
      const pts = k.spark.map((v, j) => [sx0 + (j / (k.spark.length - 1)) * (sx1 - sx0), bot - 8 - Math.sqrt(v / mx) * (bot - top - 8)]);
      const line = curve(pts);
      p(`<path d="${line} L${r1(sx1)},${ch} L${r1(sx0)},${ch} Z" fill="url(#ka${i})"${anim('fade', 0.7 + i * 0.1)}/>`);
      p(`<path d="${line}" fill="none" stroke="${k.c}" stroke-width="5" opacity="0.5" filter="url(#blur3)"/>`);
      p(`<path d="${line}" pathLength="1" fill="none" stroke="url(#kl${i})" stroke-width="2.6" stroke-linecap="round"${STATIC ? '' : ` class="draw" style="animation-delay:${r1(0.6 + i * 0.1)}s"`}/>`);
      if (k.nodes) {
        const pk = pts.reduce((a, q) => (q[1] < a[1] ? q : a), pts[0]);
        const br = [pk[0] + (pk[0] > cw - 30 ? -18 : 16), Math.max(pk[1] - 14, 52)];
        p(`<g${anim('pop', 1.6)}><path d="M${r1(pk[0])},${r1(pk[1])} Q${r1(pk[0] + 2)},${r1(br[1])} ${r1(br[0])},${r1(br[1])}" fill="none" stroke="${k.c}" stroke-width="2.2"/>`);
        p(`<circle cx="${r1(pk[0])}" cy="${r1(pk[1])}" r="4.5" fill="#0A1228" stroke="${k.c}" stroke-width="2.4"/><circle cx="${r1(br[0])}" cy="${r1(br[1])}" r="4" fill="${k.c}"/></g>`);
      }
      if (!k.nodes) { const e = pts.at(-1); p(`<circle cx="${r1(Math.min(e[0], cw - 6))}" cy="${r1(e[1])}" r="3.5" fill="${k.c}"/>`); }
    }
    p(`</g>`);
    p(`<rect x="0.6" y="0.6" width="${cw - 1.2}" height="${ch - 1.2}" rx="17.4" fill="none" stroke="${k.c}" stroke-width="1.4" stroke-opacity="0.9"/>`);
    p(`<g opacity="0.55" filter="url(#blur3)">${icon(k.icon, 26, 17, 36, k.c)}</g>${icon(k.icon, 26, 17, 36, k.c)}`);
    p(`<text x="82" y="42" font-size="16" font-weight="700" letter-spacing="0.2" fill="${FG}">${k.label}</text>`);
    p(`<text class="num" x="26" y="103" font-size="52" font-weight="800" letter-spacing="-1.5" fill="#FFFFFF">${esc(k.val)}</text>`);
    const tx = k.subIcon ? 48 : 26;
    if (k.subIcon) p(icon(k.subIcon, 26, 115, 16, k.subColor || '#F97316'));
    p(`<text x="${tx}" y="129" font-size="14.5" fill="${SUB}">${esc(k.sub)}</text>`);
    p(`</g></g>`);
  });

  // ---- heatmap panel ----
  const hx = 38, hy = 286, hw = W - 76, hh = 252;
  const panel = (x, y, w, h, color = '#2563EB') => {
    p(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="none" stroke="${color}" stroke-width="3" opacity="0.35" filter="url(#blur6)"/>`);
    p(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="url(#panel)" stroke="#24467F" stroke-width="1.3"/>`);
  };
  p(`<g${anim('fade', 0.4)}>`);
  panel(hx, hy, hw, hh);
  p(icon('bars', hx + 26, hy + 19, 26, 'url(#iconBlue)'));
  p(`<text x="${hx + 66}" y="${hy + 39}" font-size="16" font-weight="700" letter-spacing="0.2" fill="${FG}">CONTRIBUTIONS <tspan fill="${DIM}" dx="4">•</tspan><tspan dx="6">LAST 12 MONTHS</tspan></text>`);
  p(`<text class="num" x="${hx + hw - 26}" y="${hy + 39}" text-anchor="end" font-size="16" fill="${SUB}"><tspan fill="#FFFFFF" font-weight="700">${fmt(s.total)}</tspan> contributions</text></g>`);
  const HEAT = ['#101C38', '#0E3B7D', '#1663D6', '#2F8CF6', '#3BE0F5'];
  const lvl = heatLevels(s.days);
  const weeks = [];
  s.days.forEach((d) => { const wd = new Date(d.date + 'T00:00:00Z').getUTCDay(); if (wd === 0 || !weeks.length) weeks.push([]); weeks.at(-1)[wd] = d; });
  const nW = weeks.length, gx0 = hx + 86, gy0 = hy + 82, step = (hw - 86 - 40) / nW, cell = step * 0.8;
  [['Mon', 1], ['Wed', 3], ['Fri', 5]].forEach(([t, row]) => p(`<text x="${hx + 26}" y="${r1(gy0 + row * step + cell * 0.78)}" font-size="13.5" fill="${SUB}">${t}</text>`));
  let lastM = -1;
  weeks.forEach((w, i) => {
    const first = w.find(Boolean); const m = new Date(first.date + 'T00:00:00Z').getUTCMonth();
    if (m !== lastM && i < nW - 2) { if (lastM !== -1 || i < 2) p(`<text x="${r1(gx0 + i * step)}" y="${hy + 70}" font-size="13.5" fill="${SUB}">${MONTHS[m]}</text>`); lastM = m; }
    p(`<g${anim('pop', 0.5 + i * 0.012)}>`);
    w.forEach((d, wd) => {
      if (!d) return;
      const L = lvl(d.n), x = r1(gx0 + i * step), y = r1(gy0 + wd * step);
      if (L === 4) p(`<rect x="${x}" y="${y}" width="${r1(cell)}" height="${r1(cell)}" rx="3" fill="${HEAT[4]}" opacity="0.7" filter="url(#blur3)"/>`);
      p(`<rect x="${x}" y="${y}" width="${r1(cell)}" height="${r1(cell)}" rx="3" fill="${HEAT[L]}"><title>${d.n} on ${esc(longDate(d.date))}</title></rect>`);
    });
    p(`</g>`);
  });
  const ly = hy + hh - 22;
  p(`<g${anim('fade', 1.2)}>${icon('calSmall', hx + 26, ly - 14, 18, DIM)}`);
  p(`<text x="${hx + 54}" y="${ly}" font-size="14.5" fill="${SUB}">Busiest day: <tspan fill="#FFFFFF">${esc(longDate(busiest.date))}</tspan> · ${busiest.n} contribution${busiest.n === 1 ? '' : 's'}</text>`);
  const lx = hx + hw - 26 - 5 * 23 - 42;
  p(`<text x="${lx - 12}" y="${ly}" text-anchor="end" font-size="14" fill="${SUB}">Less</text>`);
  HEAT.forEach((c, k) => p(`<rect x="${lx + k * 23}" y="${ly - 14}" width="18" height="18" rx="4" fill="${c}"/>`));
  p(`<text x="${lx + 5 * 23 + 6}" y="${ly}" font-size="14" fill="${SUB}">More</text></g>`);

  // ---- bottom panels ----
  const by = 557, bh = 186, bw = (W - 76 - 20) / 2;
  // languages
  const LANG_COLORS = ['#29B6F6', '#3B82F6', '#F26B4F', '#FACC15', '#8B5CF6', '#475569'];
  const top = s.langs.slice(0, 5); const rest = s.langs.slice(5).reduce((a, l) => a + l.bytes, 0);
  const langs = rest > 0 ? [...top, { name: 'Other', bytes: rest }] : top;
  const tot = langs.reduce((a, l) => a + l.bytes, 0) || 1;
  const pct = (l) => `${r1((l.bytes / tot) * 100).toFixed(1)}%`;
  p(`<g${anim('fade', 0.9)}>`);
  panel(38, by, bw, bh);
  p(icon('code', 38 + 22, by + 19, 28, 'url(#iconBlue)'));
  p(`<text x="${38 + 64}" y="${by + 39}" font-size="16" font-weight="700" letter-spacing="0.2" fill="${FG}">LANGUAGES</text></g>`);
  const dcx = 38 + 98, dcy = by + 114, dr = 52, circ = 2 * Math.PI * dr;
  p(`<circle cx="${dcx}" cy="${dcy}" r="${dr}" fill="none" stroke="#3B82F6" stroke-width="16" opacity="0.35" filter="url(#blur6)"/>`);
  p(`<circle cx="${dcx}" cy="${dcy}" r="${dr}" fill="none" stroke="#101C38" stroke-width="13"/>`);
  let acc = 0;
  langs.forEach((l, k) => {
    const len = (l.bytes / tot) * circ, gap = langs.length > 1 ? Math.min(2.5, len / 3) : 0;
    p(`<circle cx="${dcx}" cy="${dcy}" r="${dr}" fill="none" stroke="${LANG_COLORS[k]}" stroke-width="13" stroke-dasharray="${r1(Math.max(len - gap, 0.5))} ${r1(circ)}" stroke-dashoffset="${r1(-acc)}" transform="rotate(-90 ${dcx} ${dcy})"${anim('fade', 1 + k * 0.1)}/>`);
    acc += len;
  });
  if (langs[0]) {
    p(`<text class="num" x="${dcx}" y="${dcy + 3}" text-anchor="middle" font-size="20" font-weight="800" fill="#FFFFFF">${pct(langs[0])}</text>`);
    p(`<text x="${dcx}" y="${dcy + 21}" text-anchor="middle" font-size="12.5" fill="${SUB}">${esc(langs[0].name)}</text>`);
  }
  langs.forEach((l, k) => {
    const col = k % 2, row = Math.floor(k / 2);
    const x = 38 + 188 + col * 174, y = by + 84 + row * 33;
    p(`<g${anim('rise', 1.05 + k * 0.06)}><circle cx="${x + 7}" cy="${y - 5}" r="7.5" fill="${LANG_COLORS[k]}"/>`);
    p(`<text x="${x + 24}" y="${y}" font-size="14.5" fill="${FG}">${esc(l.name)}</text>`);
    p(`<text class="num" x="${x + 160}" y="${y}" text-anchor="end" font-size="14.5" fill="${FG}">${pct(l)}</text></g>`);
  });

  // last 12 months
  const ax = 38 + bw + 20;
  const acts = [['Commits', s.commits], ['Pull requests', s.prs], ['Code reviews', s.reviews], ['Issues', s.issues]];
  const amax = Math.max(1, ...acts.map((a) => a[1]));
  p(`<g${anim('fade', 0.95)}>`);
  panel(ax, by, bw, bh);
  p(icon('bars', ax + 24, by + 19, 26, 'url(#iconBlue)'));
  p(`<text x="${ax + 66}" y="${by + 39}" font-size="16" font-weight="700" letter-spacing="0.2" fill="${FG}">LAST 12 MONTHS</text></g>`);
  acts.forEach(([name, n], k) => {
    const cyR = by + 72 + k * 30, bx = ax + 170, bwid = bw - 170 - 82;
    const w = n > 0 ? Math.max(24, (n / amax) * bwid) : 0;
    p(`<g${anim('rise', 1.1 + k * 0.06)}><text x="${ax + 24}" y="${cyR + 5.5}" font-size="16" fill="${FG}">${name}</text>`);
    p(`<rect x="${bx}" y="${cyR - 6}" width="${r1(bwid)}" height="12" rx="6" fill="#101C38"/></g>`);
    if (w) {
      p(`<rect x="${bx}" y="${cyR - 6}" width="${r1(w)}" height="12" rx="6" fill="url(#bar)" opacity="0.6" filter="url(#blur3)"/>`);
      p(`<rect${STATIC ? '' : ` class="grow" style="animation-delay:${r1(1.2 + k * 0.08)}s"`} x="${bx}" y="${cyR - 6}" width="${r1(w)}" height="12" rx="6" fill="url(#bar)"/>`);
    }
    p(`<g${anim('rise', 1.1 + k * 0.06)}><text class="num" x="${ax + bw - 26}" y="${cyR + 6}" text-anchor="end" font-size="17" font-weight="700" fill="#FFFFFF">${fmt(n)}</text></g>`);
  });

  p(`</g></svg>`);
  return out.join('\n');
}

const data = args.has('--sample') ? sample() : await live();
const svg = render(data);
let prev = ''; try { prev = await readFile(OUT, 'utf8'); } catch {}
if (prev !== svg) { await writeFile(OUT, svg); console.log('wrote', String(OUT)); } else console.log('unchanged');
