#!/usr/bin/env node
// Runs after `docusaurus build` (as the npm `postbuild` script) and cleans up the Markdown
// that docusaurus-plugin-llms generates (the per-page .md files and llms-full.txt):
//
// - Card components (<IndexCardLink>, <NarrowCardLink>, ...) become Markdown links. The plugin
//   would otherwise drop them with all their props, so docusaurus.config.js tells it to keep
//   their tags (preserveComponents) and they are converted here.
// - <LargeTabItem label="Python"> wrappers become a bold "**Python**" label, like the plugin
//   does for <TabItem>.
// - Layout-only HTML tags (<section>, <article>) are removed.
// - `pathname:///` links become absolute URLs. Docs link to files that only exist after the
//   build, such as /llms.txt, with that prefix so Docusaurus's link checker skips them; it
//   means nothing to an agent.
//
// Fenced code blocks are left untouched. This can't be a Docusaurus plugin: plugins' postBuild
// hooks run in parallel, so one can't reliably edit another's output.

import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://docs.dbos.dev';
const CARD_COMPONENTS = ['IndexCardLink', 'NarrowCardLink', 'CardLink', 'IndexCardLarge'];
const buildDir = path.resolve(process.argv[2] || 'build');

function walk(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
}

// Index of the "/>" that closes a self-closing JSX tag starting at `start`, skipping over
// quoted strings and {...} expressions (which can contain their own "/>", e.g. icon={<X />}).
function selfClosingEnd(text, start) {
  let depth = 0;
  let quote = null;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'" || c === '`') {
      quote = c;
    } else if (c === '{') {
      depth++;
    } else if (c === '}') {
      depth--;
    } else if (depth === 0 && c === '/' && text[i + 1] === '>') {
      return i + 2;
    } else if (depth === 0 && c === '>') {
      return -1; // Not self-closing.
    }
  }
  return -1;
}

function stringAttr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`));
  return m ? (m[1] ?? m[2]) : undefined;
}

// Card hrefs are written for the HTML site. Point docs links at their Markdown version when
// one exists, so agents stay in Markdown.
function resolveHref(href, pageRoute) {
  const url = new URL(href, `${SITE}${pageRoute}`);
  if (url.origin !== SITE) return url.href;
  const route = url.pathname.replace(/\/+$/, '');
  const md = `${route === '' ? '/index' : route}.md`;
  if (fs.existsSync(path.join(buildDir, md))) return `${SITE}${md}${url.hash}`;
  return `${SITE}${url.pathname}${url.search}${url.hash}`;
}

function convertCards(text, pageRoute) {
  const open = new RegExp(`<(${CARD_COMPONENTS.join('|')})\\b`, 'g');
  let out = '';
  let last = 0;
  for (let m; (m = open.exec(text)); ) {
    const end = selfClosingEnd(text, m.index + m[0].length);
    if (end === -1) continue;
    const tag = text.slice(m.index, end);
    const label = stringAttr(tag, 'label') || stringAttr(tag, 'title');
    const href = stringAttr(tag, 'href');
    const description = stringAttr(tag, 'description');
    let item = '';
    if (label) {
      const text = href ? `[${label}](${resolveHref(href, pageRoute)})` : label;
      item = `- ${text}${description ? `: ${description}` : ''}`;
    }
    // Drop the tag's indentation, which would otherwise make the item look nested.
    out += text.slice(last, m.index).replace(/[ \t]+$/, '') + item;
    last = end;
    open.lastIndex = end;
  }
  return out + text.slice(last);
}

function cleanProse(text, pageRoute) {
  let t = convertCards(text, pageRoute);
  t = t.replace(/<LargeTabItem\b[^>]*>/g, (tag) => {
    const label = stringAttr(tag, 'label') ?? stringAttr(tag, 'value');
    return label ? `\n**${label}**\n` : '';
  });
  t = t.replace(/<\/LargeTabItem>/g, '');
  t = t.replace(/<\/?(?:section|article)\b[^>]*>/g, '');
  t = t.replaceAll('pathname:///', `${SITE}/`);
  return t;
}

// Apply `fn` to everything outside fenced code blocks.
function outsideCode(text, fn) {
  const parts = text.split(/(^(?:```|~~~)[^\n]*\n[\s\S]*?^(?:```|~~~)[ \t]*$)/m);
  return parts.map((p, i) => (i % 2 === 1 ? p : fn(p))).join('');
}

// Collapse the blank lines left by removed tags, and join card items into one list.
function tidy(text) {
  return outsideCode(text, (p) =>
    p
      .replace(/\n[ \t]+(?=\n)/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^(- \[[^\n]*)\n\n(?=- \[)/gm, '$1\n'),
  );
}

let changed = 0;
for (const file of walk(buildDir)) {
  if (!file.endsWith('.md') && !file.endsWith('.txt')) continue;
  const rel = path.relative(buildDir, file).split(path.sep).join('/');
  const pageRoute = rel.endsWith('.md') ? `/${rel.slice(0, -3)}`.replace(/^\/index$/, '/') : '/';
  const before = fs.readFileSync(file, 'utf8');
  const after = tidy(outsideCode(before, (p) => cleanProse(p, pageRoute)));
  if (after !== before) {
    fs.writeFileSync(file, after);
    changed++;
  }
}
console.log(`[postprocess-markdown] Cleaned up ${changed} file(s).`);
