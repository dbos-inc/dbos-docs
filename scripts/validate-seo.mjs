#!/usr/bin/env node
// SEO and AEO checks on the built site. Run after `npm run build`:
//
//   node scripts/validate-seo.mjs [buildDir]
//
// Failures (exit code 1) are regressions we never want to ship: broken internal
// links, missing Markdown files, bad llms.txt links, unexpected noindex, and
// missing canonical URLs. Warnings and reports cover pre-existing metadata gaps;
// they are printed (and added to the GitHub step summary) but don't fail the build.

import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://docs.dbos.dev';
const buildDir = path.resolve(process.argv[2] || 'build');

// Files agents and crawlers rely on. Keep this list short and stable.
const EXPECTED_FILES = [
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
  'llms-full.txt',
  'develop-with-ai.md',
  'python/prompting.md',
  'python/tutorials/workflow-tutorial.md',
  'golang/prompting.md',
];
// Pages that must be listed in the sitemap.
const EXPECTED_IN_SITEMAP = ['/', '/quickstart', '/develop-with-ai'];
// Pages that are meant to be noindex and out of the sitemap.
const NOINDEX_ALLOWED = new Set(['/404.html', '/search']);

const failures = [];
const warnings = [];
const reports = [];
const fail = (check, msg) => failures.push({check, msg});
const warn = (check, msg) => warnings.push({check, msg});

if (!fs.existsSync(buildDir)) {
  console.error(`Build directory not found: ${buildDir}. Run \`npm run build\` first.`);
  process.exit(1);
}

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const allFiles = walk(buildDir);
const fileSet = new Set(allFiles.map((f) => path.relative(buildDir, f).split(path.sep).join('/')));

// Map a URL path to a file in the build, following Docusaurus/GitHub Pages
// conventions (trailingSlash: false serves /foo from foo.html).
function resolvePath(urlPath) {
  let p = decodeURIComponent(urlPath).replace(/^\/+/, '');
  if (p === '') return fileSet.has('index.html') ? 'index.html' : null;
  const candidates = p.endsWith('/') ? [`${p}index.html`] : [p, `${p}.html`, `${p}/index.html`];
  return candidates.find((c) => fileSet.has(c)) ?? null;
}

function routeOf(relFile) {
  if (relFile === 'index.html') return '/';
  return '/' + relFile.replace(/\/index\.html$/, '').replace(/\.html$/, '');
}

const attr = (tag, name) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];
const decode = (s) =>
  s.replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

// ---------------------------------------------------------------- HTML pages
const pages = [];
for (const rel of [...fileSet].filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(buildDir, rel), 'utf8');
  const head = html.slice(0, html.indexOf('</head>') + 1 || undefined);
  const isRedirect = /http-equiv="refresh"/i.test(head);
  const metaTags = head.match(/<meta[^>]*>/g) || [];
  const robots = metaTags.find((t) => /name="robots"/.test(t));
  pages.push({
    rel,
    route: routeOf(rel),
    html,
    isRedirect,
    isDoc: /docs-doc-page/.test(html.slice(0, 2000)),
    title: decode(head.match(/<title[^>]*>([^<]*)<\/title>/)?.[1] ?? ''),
    description: decode(attr(metaTags.find((t) => /name="description"/.test(t)) ?? '', 'content') ?? ''),
    canonical: attr(head.match(/<link[^>]*rel="canonical"[^>]*>/)?.[0] ?? '', 'href'),
    noindex: robots ? /noindex/i.test(attr(robots, 'content') ?? '') : false,
  });
}
const contentPages = pages.filter((p) => !p.isRedirect && p.rel !== '404.html');

// ---------------------------------------------------------------- Sitemap
const sitemapUrls = fs.existsSync(path.join(buildDir, 'sitemap.xml'))
  ? [...fs.readFileSync(path.join(buildDir, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  : [];
const sitemapRoutes = new Set(sitemapUrls.map((u) => u.replace(SITE, '') || '/'));
const indexable = contentPages.filter((p) => !NOINDEX_ALLOWED.has(p.route));

// ---------------------------------------------------------------- Failures
for (const f of EXPECTED_FILES) {
  if (!fileSet.has(f)) fail('expected-file', `Missing ${f}`);
}

for (const p of contentPages) {
  if (!p.isDoc) continue;
  const md = p.route === '/' ? 'index.md' : `${p.route.slice(1)}.md`;
  if (!fileSet.has(md)) {
    fail('markdown', `${p.route} has no Markdown version (${md})`);
    continue;
  }
  const mdText = fs.readFileSync(path.join(buildDir, md), 'utf8');
  if (mdText.includes('pathname:///')) {
    fail('markdown', `${md} contains a pathname:/// link (run scripts/postprocess-markdown.mjs)`);
  }
  // MDX that should have been converted to Markdown (outside fenced code blocks).
  const prose = mdText.replace(/^(?:```|~~~)[^\n]*\n[\s\S]*?^(?:```|~~~)[ \t]*$/gm, '');
  const leaked = prose.match(
    /^import\s.+\sfrom\s['"].+$|<\/?(?:IndexCardLink|NarrowCardLink|CardLink|IndexCardLarge|LargeTabItem|LargeTabs)\b|<\/?(?:section|article)\b/m,
  );
  if (leaked) fail('markdown', `${md} contains unconverted MDX: ${leaked[0].slice(0, 60)}`);
  for (const m of prose.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)) {
    if (!/^https?:\/\//.test(m[1])) warn('markdown-image', `${md} has an image without a URL: ${m[1]}`);
  }
  const head = mdText.slice(0, 200).trimStart().toLowerCase();
  if (head.startsWith('<!doctype') || head.startsWith('<html')) {
    fail('markdown', `${md} contains HTML, not Markdown`);
  }
}

for (const p of indexable) {
  if (p.noindex) fail('noindex', `${p.route} is noindex`);
  if (!p.canonical) {
    fail('canonical', `${p.route} has no canonical URL`);
  } else if (p.canonical !== `${SITE}${p.route === '/' ? '/' : p.route}`) {
    fail('canonical', `${p.route} has canonical ${p.canonical}`);
  }
}

// Internal links in HTML. Docusaurus checks links it renders, but not raw
// hrefs in MDX/HTML or links to static files, so check every href.
const brokenLinks = new Map();
for (const p of contentPages) {
  const base = new URL(p.route, SITE);
  for (const m of p.html.matchAll(/<a\s[^>]*href="([^"]+)"/g)) {
    const href = decode(m[1]);
    if (/^(mailto:|tel:|javascript:|#)/.test(href)) continue;
    let url;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.origin !== SITE) continue;
    if (!resolvePath(url.pathname)) {
      const key = url.pathname;
      if (!brokenLinks.has(key)) brokenLinks.set(key, new Set());
      brokenLinks.get(key).add(p.route);
    }
  }
}
for (const [target, from] of brokenLinks) {
  fail('internal-link', `${target} (linked from ${[...from].slice(0, 3).join(', ')}${from.size > 3 ? ', ...' : ''})`);
}

// llms.txt links must point at Markdown files that exist in this build.
if (fileSet.has('llms.txt')) {
  const llms = fs.readFileSync(path.join(buildDir, 'llms.txt'), 'utf8');
  for (const f of ['llms.txt', 'llms-full.txt']) {
    if (fileSet.has(f) && fs.readFileSync(path.join(buildDir, f), 'utf8').includes('pathname:///')) {
      fail('llms-txt', `${f} contains a pathname:/// link`);
    }
  }
  const links = [...llms.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)].map((m) => m[1]);
  let internal = 0;
  for (const link of links) {
    const url = new URL(link);
    if (url.origin !== SITE) continue;
    internal++;
    if (!resolvePath(url.pathname)) fail('llms-txt', `Broken link ${link}`);
  }
  const docPages = contentPages.filter((p) => p.isDoc).length;
  reports.push(`llms.txt lists ${internal} documentation links (${docPages} doc pages in the build).`);
  if (internal < docPages) {
    fail('llms-txt', `llms.txt lists ${internal} docs but the build has ${docPages} doc pages`);
  }
}

for (const route of EXPECTED_IN_SITEMAP) {
  if (!sitemapRoutes.has(route)) fail('sitemap', `${route} is not in sitemap.xml`);
}

// ---------------------------------------------------------------- Warnings
for (const p of indexable) {
  if (!p.description) warn('description', `${p.route} has no meta description`);
  const article = p.html.match(/<article[\s\S]*<\/article>/)?.[0] ?? p.html;
  const h1s = (article.match(/<h1[\s>]/g) || []).length;
  if (p.isDoc && h1s !== 1) warn('h1', `${p.route} has ${h1s} H1 headings`);
}

// ---------------------------------------------------------------- Reports
const byTitle = new Map();
for (const p of indexable) {
  if (!byTitle.has(p.title)) byTitle.set(p.title, []);
  byTitle.get(p.title).push(p.route);
}
const duplicates = [...byTitle].filter(([, routes]) => routes.length > 1).sort((a, b) => b[1].length - a[1].length);
reports.push(`${duplicates.length} page titles are shared by more than one page:`);
for (const [title, routes] of duplicates) reports.push(`  "${title}": ${routes.join(', ')}`);

const byDescription = new Map();
for (const p of indexable) {
  if (!p.description) continue;
  if (!byDescription.has(p.description)) byDescription.set(p.description, []);
  byDescription.get(p.description).push(p.route);
}
const duplicateDescriptions = [...byDescription].filter(([, routes]) => routes.length > 1);
reports.push(`${duplicateDescriptions.length} meta descriptions are shared by more than one page:`);
for (const [description, routes] of duplicateDescriptions) {
  reports.push(`  "${description.slice(0, 80)}${description.length > 80 ? '...' : ''}": ${routes.join(', ')}`);
}

const notInSitemap = indexable.filter((p) => !sitemapRoutes.has(p.route)).map((p) => p.route);
const sitemapMissingFile = [...sitemapRoutes].filter((r) => !resolvePath(r));
reports.push(
  `Sitemap: ${sitemapRoutes.size} URLs; ${indexable.length} indexable pages; ` +
    `${notInSitemap.length} indexable pages not in the sitemap; ${sitemapMissingFile.length} sitemap URLs with no page.`,
);
for (const r of notInSitemap) reports.push(`  not in sitemap: ${r}`);
for (const r of sitemapMissingFile) reports.push(`  no page for sitemap URL: ${r}`);

reports.push(`Checked ${pages.length} HTML files (${indexable.length} indexable, ${pages.length - contentPages.length} redirects/404).`);

// ---------------------------------------------------------------- Output
function section(title, items, fmt) {
  const lines = [`\n## ${title} (${items.length})`];
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.check)) groups.set(item.check, []);
    groups.get(item.check).push(item.msg);
  }
  for (const [check, msgs] of groups) {
    lines.push(`\n### ${check} (${msgs.length})`);
    lines.push(...msgs.map(fmt));
  }
  return lines;
}

const out = [
  '# SEO and AEO validation',
  ...section('Failures', failures, (m) => `- ${m}`),
  ...section('Warnings', warnings, (m) => `- ${m}`),
  '\n## Report',
  ...reports.map((r) => (r.startsWith('  ') ? `    ${r.trim()}` : `- ${r}`)),
];
const text = out.join('\n') + '\n';
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);

if (failures.length > 0) {
  console.error(`SEO validation failed with ${failures.length} failure(s).`);
  process.exit(1);
}
console.log(`SEO validation passed with ${warnings.length} warning(s).`);
