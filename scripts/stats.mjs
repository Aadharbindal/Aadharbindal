// Renders assets/stats-s1.svg: a GitHub stats dashboard in the README's theme.
// Usage:  GH_TOKEN=... node scripts/stats.mjs            (live data, used by the workflow)
//         node scripts/stats.mjs --sample [--static]     (stand-in data, for previews)
import { writeFile, readFile } from 'node:fs/promises';

const LOGIN = process.env.STATS_LOGIN || 'Aadharbindal';
const OUT = process.env.STATS_OUT || new URL('../assets/stats-s1.svg', import.meta.url);
const args = new Set(process.argv.slice(2));
const STATIC = args.has('--static');

// ---------- theme (taken from the existing README assets) ----------
const T = {
  bg: '#060914', panel: '#0b1222', line: '#1b2740', fg: '#e6ecf7', muted: '#aebbd3', label: '#8fa0c0',
  heat: ['#0f1a2e', '#0c3466', '#1d4ed8', '#3b82f6', '#38bdf8'],
  langs: ['#38bdf8', '#3b82f6', '#818cf8', '#22d3ee', '#a78bfa', '#475569'],
};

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

// ---------- render ----------
function render(s) {
  const W = 1000, H = 640;
  const st = streaks(s.days);
  const busiest = s.days.reduce((a, d) => (d.n > a.n ? d : a), { n: -1 });
  const updated = longDate(s.days.at(-1).date);
  const out = [];
  const p = (x) => out.push(x);

  p(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="GitHub stats for ${esc(LOGIN)}: ${fmt(s.total)} contributions in the last year, ${st.current}-day current streak, ${fmt(s.mergedAll)} pull requests merged, ${fmt(s.stars)} stars.">`);
  p(`<defs>
<linearGradient id="name" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#38bdf8"/><stop offset="55%" stop-color="#3b82f6"/><stop offset="100%" stop-color="#1d4ed8"/></linearGradient>
<linearGradient id="rule" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#38bdf8"/><stop offset="60%" stop-color="#3b82f6" stop-opacity="0.35"/><stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/></linearGradient>
<linearGradient id="bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient>
<linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3b82f6" stop-opacity="0.10"/><stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/></linearGradient>
<radialGradient id="glow" cx="0.15" cy="0" r="0.9"><stop offset="0%" stop-color="#3b82f6" stop-opacity="0.18"/><stop offset="100%" stop-color="#060914" stop-opacity="0"/></radialGradient>
<clipPath id="c"><rect width="${W}" height="${H}" rx="18"/></clipPath>
</defs><style>
text { font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif; text-rendering:optimizeLegibility; font-kerning:normal; -webkit-font-smoothing:antialiased; }
.num { font-variant-numeric:tabular-nums; }
@keyframes popIn { 0% { opacity:0; transform:translateY(6px) scale(.96); } 100% { opacity:1; transform:translateY(0) scale(1); } }
@keyframes riseIn { 0% { opacity:0; transform:translateY(8px); } 100% { opacity:1; transform:translateY(0); } }
@keyframes drawRule { 0% { transform:scaleX(0); } 100% { transform:scaleX(1); } }
@keyframes fadeIn { 0% { opacity:0; } 100% { opacity:1; } }
.pop  { opacity:0; transform-box:fill-box; transform-origin:center; animation:popIn .5s cubic-bezier(.22,1,.36,1) forwards; }
.rise { opacity:0; animation:riseIn .6s cubic-bezier(.22,1,.36,1) forwards; }
.rule { transform-box:fill-box; transform-origin:left center; transform:scaleX(0); animation:drawRule .8s cubic-bezier(.22,1,.36,1) forwards; }
.fade { opacity:0; animation:fadeIn .45s ease-out forwards; }
@media (prefers-reduced-motion: reduce) { .pop,.rise,.fade { opacity:1; animation:none; transform:none; } .rule { transform:none; animation:none; } }
</style>`);
  p(`<g clip-path="url(#c)"><rect width="${W}" height="${H}" fill="${T.bg}"/><rect width="${W}" height="${H}" fill="url(#glow)"/>`);

  // header
  p(`<g${anim('rise', 0)}><text x="36" y="52" font-size="26" font-weight="800" letter-spacing="-0.6" fill="url(#name)">GITHUB STATS</text>`);
  p(`<text x="964" y="50" text-anchor="end" font-size="12.5" fill="${T.label}" letter-spacing="0.4">Updated ${esc(updated)}</text></g>`);
  p(`<rect${STATIC ? '' : ' class="rule"'} x="36" y="68" width="928" height="2" rx="1" fill="url(#rule)"/>`);

  // KPI cards
  const kpis = [
    ['CONTRIBUTIONS', fmt(s.total), 'in the last 12 months'],
    ['CURRENT STREAK', `${st.current}`, `days · longest ${st.longest}`, 'd'],
    ['MERGED PRS', fmt(s.mergedAll), `of ${fmt(s.prsAll)} opened, all time`],
    ['STARS EARNED', fmt(s.stars), `${fmt(s.repos)} repos · ${fmt(s.followers)} followers`],
  ];
  const cw = 220, cg = 16, cy = 92, ch = 108;
  kpis.forEach(([label, val, sub], i) => {
    const x = 36 + i * (cw + cg);
    p(`<g transform="translate(${x},${cy})"><g${anim('pop', 0.15 + i * 0.08)}>`);
    p(`<rect width="${cw}" height="${ch}" rx="14" fill="${T.panel}" stroke="${T.line}"/><rect width="${cw}" height="${ch / 2}" rx="14" fill="url(#sheen)"/>`);
    p(`<rect x="20" y="0" width="30" height="3" rx="1.5" fill="url(#name)"/>`);
    p(`<text x="20" y="30" font-size="11.5" font-weight="700" letter-spacing="1.3" fill="${T.label}">${label}</text>`);
    p(`<text class="num" x="20" y="72" font-size="34" font-weight="800" letter-spacing="-0.8" fill="${i === 0 ? 'url(#name)' : T.fg}">${esc(val)}</text>`);
    p(`<text x="20" y="94" font-size="12.5" fill="${T.muted}">${esc(sub)}</text></g></g>`);
  });

  // heatmap panel
  const hx = 36, hy = 218, hw = 928, hh = 222;
  p(`<g${anim('fade', 0.4)}><rect x="${hx}" y="${hy}" width="${hw}" height="${hh}" rx="14" fill="${T.panel}" stroke="${T.line}"/>`);
  p(`<text x="${hx + 20}" y="${hy + 32}" font-size="13" font-weight="700" letter-spacing="1.4" fill="${T.label}">CONTRIBUTIONS · LAST 12 MONTHS</text>`);
  p(`<text class="num" x="${hx + hw - 20}" y="${hy + 32}" text-anchor="end" font-size="13" fill="${T.muted}"><tspan fill="${T.fg}" font-weight="700">${fmt(s.total)}</tspan> contributions</text></g>`);
  const weeks = [];
  s.days.forEach((d) => { const wd = new Date(d.date + 'T00:00:00Z').getUTCDay(); if (wd === 0 || !weeks.length) weeks.push([]); weeks.at(-1)[wd] = d; });
  const nW = weeks.length, gx0 = hx + 48, gy0 = hy + 66, step = (hw - 48 - 20) / nW, cell = step * 0.78;
  const max = Math.max(1, ...s.days.map((d) => d.n));
  const level = (n) => (n === 0 ? 0 : Math.min(4, 1 + Math.floor((n / max) * 3.999)));
  ['Mon', 'Wed', 'Fri'].forEach((t, k) => p(`<text x="${hx + 20}" y="${gy0 + (1 + 2 * k) * step + cell * 0.78}" font-size="10.5" fill="${T.label}">${t}</text>`));
  let lastM = -1;
  weeks.forEach((w, i) => {
    const first = w.find(Boolean); const m = new Date(first.date + 'T00:00:00Z').getUTCMonth();
    if (m !== lastM && i < nW - 2) { if (lastM !== -1 || i < 2) p(`<text x="${gx0 + i * step}" y="${gy0 - 10}" font-size="10.5" fill="${T.label}">${MONTHS[m]}</text>`); lastM = m; }
    p(`<g${anim('pop', 0.5 + i * 0.012)}>`);
    w.forEach((d, wd) => { if (d) p(`<rect x="${r1(gx0 + i * step)}" y="${r1(gy0 + wd * step)}" width="${r1(cell)}" height="${r1(cell)}" rx="2.6" fill="${T.heat[level(d.n)]}"><title>${d.n} on ${esc(longDate(d.date))}</title></rect>`); });
    p(`</g>`);
  });
  const ly = gy0 + 7 * step + 18;
  p(`<g${anim('fade', 1.2)}><text x="${hx + 20}" y="${ly}" font-size="12" fill="${T.muted}">Busiest day: <tspan fill="${T.fg}">${esc(longDate(busiest.date))}</tspan> · ${busiest.n} contributions</text>`);
  const lx = hx + hw - 20 - 5 * 16 - 34;
  p(`<text x="${lx - 8}" y="${ly}" text-anchor="end" font-size="11" fill="${T.label}">Less</text>`);
  T.heat.forEach((c, k) => p(`<rect x="${lx + k * 16}" y="${ly - 10}" width="12" height="12" rx="2.6" fill="${c}"/>`));
  p(`<text x="${lx + 5 * 16 + 4}" y="${ly}" font-size="11" fill="${T.label}">More</text></g>`);

  // bottom panels
  const by = 456, bh = 160, bw = 456;
  // languages
  const top = s.langs.slice(0, 5); const rest = s.langs.slice(5).reduce((a, l) => a + l.bytes, 0);
  const langs = rest > 0 ? [...top, { name: 'Other', bytes: rest }] : top;
  const tot = langs.reduce((a, l) => a + l.bytes, 0) || 1;
  p(`<g${anim('fade', 0.9)}><rect x="36" y="${by}" width="${bw}" height="${bh}" rx="14" fill="${T.panel}" stroke="${T.line}"/>`);
  p(`<text x="56" y="${by + 32}" font-size="13" font-weight="700" letter-spacing="1.4" fill="${T.label}">LANGUAGES</text></g>`);
  const barX = 56, barW = bw - 40, barY = by + 50;
  p(`<clipPath id="lb"><rect x="${barX}" y="${barY}" width="${barW}" height="10" rx="5"/></clipPath><g clip-path="url(#lb)"><g${STATIC ? '' : ' class="rule" style="animation-delay:1s"'}>`);
  let acc = 0;
  langs.forEach((l, k) => { const w = (l.bytes / tot) * barW; p(`<rect x="${r1(barX + acc)}" y="${barY}" width="${r1(w + 0.5)}" height="10" fill="${T.langs[k]}"/>`); acc += w; });
  p(`</g></g>`);
  langs.forEach((l, k) => {
    const col = k % 2, row = Math.floor(k / 2), x = barX + col * (barW / 2), y = barY + 40 + row * 26;
    p(`<g${anim('rise', 1.05 + k * 0.06)}><circle cx="${x + 5}" cy="${y - 4}" r="5" fill="${T.langs[k]}"/><text x="${x + 18}" y="${y}" font-size="13" fill="${T.fg}">${esc(l.name)}</text>`);
    p(`<text class="num" x="${x + barW / 2 - 16}" y="${y}" text-anchor="end" font-size="12.5" fill="${T.muted}">${r1((l.bytes / tot) * 100).toFixed(1)}%</text></g>`);
  });

  // this year
  const ax = 36 + bw + 16;
  const acts = [['Commits', s.commits], ['Pull requests', s.prs], ['Code reviews', s.reviews], ['Issues', s.issues]];
  const amax = Math.max(1, ...acts.map((a) => a[1]));
  p(`<g${anim('fade', 0.95)}><rect x="${ax}" y="${by}" width="${bw}" height="${bh}" rx="14" fill="${T.panel}" stroke="${T.line}"/>`);
  p(`<text x="${ax + 20}" y="${by + 32}" font-size="13" font-weight="700" letter-spacing="1.4" fill="${T.label}">LAST 12 MONTHS</text></g>`);
  acts.forEach(([name, n], k) => {
    const y = by + 62 + k * 26, tx = ax + 20, bx = ax + 140, bwid = bw - 140 - 70;
    p(`<g${anim('rise', 1.1 + k * 0.06)}><text x="${tx}" y="${y}" font-size="13" fill="${T.fg}">${name}</text>`);
    p(`<rect x="${bx}" y="${y - 9}" width="${bwid}" height="8" rx="4" fill="${T.heat[0]}"/></g>`);
    p(`<rect${STATIC ? '' : ` class="rule" style="animation-delay:${r1(1.2 + k * 0.08)}s"`} x="${bx}" y="${y - 9}" width="${r1(Math.max(n > 0 ? 8 : 0, (n / amax) * bwid))}" height="8" rx="4" fill="url(#bar)"/>`);
    p(`<g${anim('rise', 1.1 + k * 0.06)}><text class="num" x="${ax + bw - 20}" y="${y}" text-anchor="end" font-size="13" font-weight="700" fill="${T.fg}">${fmt(n)}</text></g>`);
  });

  p(`</g></svg>`);
  return out.join('\n');
}

const data = args.has('--sample') ? sample() : await live();
const svg = render(data);
let prev = ''; try { prev = await readFile(OUT, 'utf8'); } catch {}
if (prev !== svg) { await writeFile(OUT, svg); console.log('wrote', String(OUT)); } else console.log('unchanged');
