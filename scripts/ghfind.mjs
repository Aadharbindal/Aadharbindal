// Fetches the public ghfind score, keeps a daily history in data/ghfind-history.csv,
// and renders assets/ghfind-s1.svg in the README's theme. Runs in the GitHub Action.
// Usage: node scripts/ghfind.mjs              (live, from ghfind's public API)
//        node scripts/ghfind.mjs --sample [--static]   (preview with the 14 Dec 2026 report)
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const LOGIN = process.env.STATS_LOGIN || 'Aadharbindal';
const HIST = new URL('../data/ghfind-history.csv', import.meta.url);
const OUT = process.env.GHFIND_OUT || new URL('../assets/ghfind-s1.svg', import.meta.url);
const args = new Set(process.argv.slice(2));
const STATIC = args.has('--static');

// Max points per area, from ghfind's scoring/src/score-presentation.ts (sums to 100).
const AREAS = [
  ['account_maturity', 'Account maturity', 10],
  ['original_project_quality', 'Original & led projects', 18],
  ['contribution_quality', 'Contribution quality', 27],
  ['ecosystem_impact', 'Ecosystem impact', 20],
  ['community_influence', 'Community influence', 8],
  ['activity_authenticity', 'Activity authenticity', 17],
];
// Realm ladder, from ghfind's internal/agentcli/realm.go.
const REALMS = [[90, 'Grand Ascension'], [80, 'Body Integration'], [70, 'Spatial Tempering'], [60, 'Deity Transformation'],
  [50, 'Nascent Soul'], [40, 'Core Formation'], [30, 'Foundation Est.'], [0, 'Qi Condensation']];
const T = { bg: '#060914', panel: '#0b1222', line: '#1b2740', fg: '#e6ecf7', muted: '#aebbd3', label: '#8fa0c0', track: '#0f1a2e' };

// ---------- data ----------
async function live() {
  const res = await fetch(`https://ghfind.com/api/score/${encodeURIComponent(LOGIN)}`, {
    headers: { Accept: 'application/json', 'User-Agent': `${LOGIN}-profile-stats` },
  });
  if (!res.ok) throw new Error(`ghfind answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const j = await res.json();
  if (typeof j.final_score !== 'number' || !j.sub_scores) throw new Error('Unexpected ghfind answer: ' + JSON.stringify(j).slice(0, 300));
  return j;
}
const sample = () => ({
  final_score: 41.0, scanned_at: Date.UTC(2026, 11, 14),
  sub_scores: { account_maturity: 5.6, original_project_quality: 8.2, contribution_quality: 8.0, ecosystem_impact: 0, community_influence: 3.6, activity_authenticity: 15.6 },
  percentile: { beat: 53.4, total: 36568, rank: 16968 },
});

// ---------- helpers ----------
const r1 = (n) => Math.round(Number(n) * 10) / 10;
const fmt = (n) => Number(n).toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const longDate = (iso) => { const d = new Date(iso + 'T00:00:00Z'); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const anim = (cls, delay) => (STATIC ? '' : ` class="${cls}" style="animation-delay:${r1(delay)}s"`);

async function updateHistory(j, date) {
  const header = 'date,score,' + AREAS.map(([k]) => k).join(',') + ',rank';
  let rows = [];
  try { rows = (await readFile(HIST, 'utf8')).trim().split('\n').slice(1).filter(Boolean); } catch {}
  rows = rows.filter((r) => !r.startsWith(date + ','));
  rows.push([date, r1(j.final_score).toFixed(1), ...AREAS.map(([k]) => r1(j.sub_scores[k] ?? 0).toFixed(1)), j.percentile?.rank ?? ''].join(','));
  rows.sort();
  await mkdir(new URL('.', HIST), { recursive: true });
  await writeFile(HIST, [header, ...rows].join('\n') + '\n');
  return rows.map((r) => { const c = r.split(','); return { date: c[0], score: Number(c[1]) }; });
}

// ---------- render ----------
function render(j, hist, updated) {
  const W = 1000, H = 556;
  const score = r1(j.final_score), level = Math.min(100, Math.max(1, Math.floor(j.final_score)));
  const realm = REALMS.find(([min]) => j.final_score >= min)[1];
  const pc = j.percentile || {};
  const beat = pc.beat == null ? null : r1(pc.beat <= 1 ? pc.beat * 100 : pc.beat);
  const out = []; const p = (x) => out.push(x);

  p(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="ghfind score for ${esc(LOGIN)}: ${score} out of 100, level ${level}, ${esc(realm)}${pc.rank ? `, rank ${fmt(pc.rank)} of ${fmt(pc.total)}` : ''}.">`);
  p(`<defs>
<linearGradient id="name" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#38bdf8"/><stop offset="55%" stop-color="#3b82f6"/><stop offset="100%" stop-color="#1d4ed8"/></linearGradient>
<linearGradient id="rule" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#38bdf8"/><stop offset="60%" stop-color="#3b82f6" stop-opacity="0.35"/><stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/></linearGradient>
<linearGradient id="bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient>
<linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#1d4ed8"/></linearGradient>
<linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3b82f6" stop-opacity="0.35"/><stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/></linearGradient>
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
@keyframes sweep { 0% { stroke-dashoffset:var(--len); } 100% { stroke-dashoffset:var(--off); } }
.pop  { opacity:0; transform-box:fill-box; transform-origin:center; animation:popIn .5s cubic-bezier(.22,1,.36,1) forwards; }
.rise { opacity:0; animation:riseIn .6s cubic-bezier(.22,1,.36,1) forwards; }
.rule { transform-box:fill-box; transform-origin:left center; transform:scaleX(0); animation:drawRule .8s cubic-bezier(.22,1,.36,1) forwards; }
.fade { opacity:0; animation:fadeIn .45s ease-out forwards; }
.sweep { animation:sweep 1.4s cubic-bezier(.22,1,.36,1) .3s both; }
@media (prefers-reduced-motion: reduce) { .pop,.rise,.fade { opacity:1; animation:none; transform:none; } .rule { transform:none; animation:none; } .sweep { animation:none; } }
</style>`);
  p(`<g clip-path="url(#c)"><rect width="${W}" height="${H}" fill="${T.bg}"/><rect width="${W}" height="${H}" fill="url(#glow)"/>`);

  // header
  p(`<g${anim('rise', 0)}><text x="36" y="52" font-size="26" font-weight="800" letter-spacing="-0.6" fill="url(#name)">GHFIND SCORE</text>`);
  p(`<text x="964" y="50" text-anchor="end" font-size="12.5" fill="${T.label}" letter-spacing="0.4">Scored ${esc(updated)} · ghfind.com</text></g>`);
  p(`<rect${STATIC ? '' : ' class="rule"'} x="36" y="68" width="928" height="2" rx="1" fill="url(#rule)"/>`);

  // score ring panel
  const py = 92, ph = 262, lw = 300;
  p(`<g${anim('pop', 0.15)}><rect x="36" y="${py}" width="${lw}" height="${ph}" rx="14" fill="${T.panel}" stroke="${T.line}"/><rect x="36" y="${py}" width="${lw}" height="${ph / 2}" rx="14" fill="url(#sheen)"/>`);
  const cx = 36 + lw / 2, cy = py + 104, R = 70, len = 2 * Math.PI * R, off = len * (1 - Math.min(100, score) / 100);
  p(`<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${T.track}" stroke-width="12"/>`);
  p(`<circle${STATIC ? '' : ' class="sweep"'} cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="url(#ring)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${r1(len)}" stroke-dashoffset="${r1(off)}" style="--len:${r1(len)};--off:${r1(off)}" transform="rotate(-90 ${cx} ${cy})"/>`);
  p(`<text class="num" x="${cx}" y="${cy + 8}" text-anchor="middle" font-size="40" font-weight="800" letter-spacing="-1" fill="url(#name)">${score.toFixed(1)}</text>`);
  p(`<text x="${cx}" y="${cy + 30}" text-anchor="middle" font-size="12" fill="${T.label}" letter-spacing="1">OUT OF 100</text>`);
  p(`<text x="${cx}" y="${py + 210}" text-anchor="middle" font-size="16" font-weight="700" fill="${T.fg}">Lv ${level} · ${esc(realm)}</text>`);
  const rankLine = pc.rank ? `Rank #${fmt(pc.rank)} of ${fmt(pc.total)}` : 'Rank not listed yet';
  p(`<text class="num" x="${cx}" y="${py + 234}" text-anchor="middle" font-size="12.5" fill="${T.muted}">${esc(rankLine)}${beat != null ? ` · ahead of ${beat}%` : ''}</text></g>`);

  // areas panel
  const ax = 36 + lw + 16, aw = 928 - lw - 16;
  p(`<g${anim('fade', 0.3)}><rect x="${ax}" y="${py}" width="${aw}" height="${ph}" rx="14" fill="${T.panel}" stroke="${T.line}"/>`);
  p(`<text x="${ax + 20}" y="${py + 32}" font-size="13" font-weight="700" letter-spacing="1.4" fill="${T.label}">SCORE BY AREA</text>`);
  p(`<text x="${ax + aw - 20}" y="${py + 32}" text-anchor="end" font-size="12" fill="${T.label}">track length = most points available</text></g>`);
  const maxMax = Math.max(...AREAS.map((a) => a[2]));
  const bx = ax + 200, bwMax = aw - 200 - 96;
  AREAS.forEach(([k, name, max], i) => {
    const v = r1(j.sub_scores[k] ?? 0), y = py + 66 + i * 32, tw = (max / maxMax) * bwMax, fw = Math.max(v > 0 ? 6 : 0, (v / maxMax) * bwMax);
    p(`<g${anim('rise', 0.45 + i * 0.07)}><text x="${ax + 20}" y="${y + 4}" font-size="13.5" fill="${T.fg}">${esc(name)}</text>`);
    p(`<rect x="${bx}" y="${y - 5}" width="${r1(tw)}" height="10" rx="5" fill="${T.track}"/></g>`);
    p(`<rect${STATIC ? '' : ` class="rule" style="animation-delay:${r1(0.6 + i * 0.08)}s"`} x="${bx}" y="${y - 5}" width="${r1(fw)}" height="10" rx="5" fill="url(#bar)"/>`);
    p(`<g${anim('rise', 0.45 + i * 0.07)}><text class="num" x="${ax + aw - 20}" y="${y + 4}" text-anchor="end" font-size="13" fill="${T.muted}"><tspan fill="${T.fg}" font-weight="700">${v.toFixed(1)}</tspan> / ${max}</text></g>`);
  });

  // trend panel
  const ty = py + ph + 16, th = H - ty - 20;
  p(`<g${anim('fade', 0.8)}><rect x="36" y="${ty}" width="928" height="${th}" rx="14" fill="${T.panel}" stroke="${T.line}"/>`);
  p(`<text x="56" y="${ty + 32}" font-size="13" font-weight="700" letter-spacing="1.4" fill="${T.label}">SCORE OVER TIME</text>`);
  const first = hist[0], last = hist.at(-1), delta = r1(last.score - first.score);
  const deltaTxt = hist.length < 2 ? 'Tracking started · a new point every day' : `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} since ${longDate(first.date)}`;
  p(`<text class="num" x="944" y="${ty + 32}" text-anchor="end" font-size="12.5" fill="${hist.length >= 2 && delta > 0 ? '#38bdf8' : T.muted}">${esc(deltaTxt)}</text></g>`);
  const gx0 = 92, gx1 = 924, gy0 = ty + 50, gy1 = ty + th - 22;
  const lo = Math.max(0, Math.floor(Math.min(...hist.map((h) => h.score)) - 4)), hi = Math.min(100, Math.ceil(Math.max(...hist.map((h) => h.score)) + 4));
  const t0 = Date.parse(first.date), t1 = Date.parse(last.date), span = Math.max(1, t1 - t0);
  const X = (d) => (hist.length < 2 ? (gx0 + gx1) / 2 : gx0 + ((Date.parse(d) - t0) / span) * (gx1 - gx0));
  const Y = (s) => gy1 - ((s - lo) / Math.max(1, hi - lo)) * (gy1 - gy0);
  [lo, hi].forEach((v) => {
    p(`<line x1="${gx0}" x2="${gx1}" y1="${r1(Y(v))}" y2="${r1(Y(v))}" stroke="${T.line}" stroke-dasharray="3 4"/>`);
    p(`<text class="num" x="${gx0 - 10}" y="${r1(Y(v) + 4)}" text-anchor="end" font-size="11" fill="${T.label}">${v}</text>`);
  });
  if (hist.length >= 2) {
    const pts = hist.map((h) => `${r1(X(h.date))},${r1(Y(h.score))}`);
    p(`<g${anim('fade', 1.0)}><path d="M${pts[0]} L${pts.join(' L')} L${r1(X(last.date))},${gy1} L${r1(X(first.date))},${gy1} Z" fill="url(#area)"/>`);
    p(`<polyline points="${pts.join(' ')}" fill="none" stroke="url(#bar)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></g>`);
    p(`<text x="${gx0}" y="${gy1 + 16}" font-size="11" fill="${T.label}">${esc(longDate(first.date))}</text>`);
    p(`<text x="${gx1}" y="${gy1 + 16}" text-anchor="end" font-size="11" fill="${T.label}">${esc(longDate(last.date))}</text>`);
  }
  p(`<g${anim('pop', 1.2)}><circle cx="${r1(X(last.date))}" cy="${r1(Y(last.score))}" r="9" fill="#3b82f6" opacity="0.25"/><circle cx="${r1(X(last.date))}" cy="${r1(Y(last.score))}" r="4.5" fill="#38bdf8"/>`);
  p(`<text class="num" x="${r1(X(last.date)) - (hist.length >= 2 ? 10 : -14)}" y="${r1(Y(last.score)) - 12}" text-anchor="${hist.length >= 2 ? 'end' : 'start'}" font-size="12.5" font-weight="700" fill="${T.fg}">${last.score.toFixed(1)}</text></g>`);

  p(`</g></svg>`);
  return out.join('\n');
}

const j = args.has('--sample') ? sample() : await live();
const scoredOn = j.scanned_at ? new Date(j.scanned_at).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
const hist = args.has('--sample')
  ? [{ date: '2026-12-14', score: 41.0 }]
  : await updateHistory(j, new Date().toISOString().slice(0, 10));
if (args.has('--sample') && args.has('--trend')) hist.push({ date: '2026-12-29', score: 43.2 }, { date: '2027-01-12', score: 46.8 });
hist.sort((a, b) => a.date.localeCompare(b.date));
await writeFile(OUT, render(j, hist, longDate(scoredOn)));
console.log(`ghfind: ${LOGIN} scored ${r1(j.final_score)}`);
