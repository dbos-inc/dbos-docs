#!/usr/bin/env node
// Runs after `docusaurus build` (as the npm `postbuild` script).
//
// Docs link to files that only exist after the build, such as /llms.txt, with
// Docusaurus's `pathname:///` prefix, which skips its link checker and gives a
// plain relative href in HTML. docusaurus-plugin-llms copies those links into the
// generated .md files and llms-full.txt unchanged, where `pathname:///` means
// nothing to an agent. Rewrite them there to absolute URLs.
//
// This can't be a Docusaurus plugin: plugins' postBuild hooks run in parallel,
// so one can't reliably edit another's output.

import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://docs.dbos.dev';
const buildDir = path.resolve(process.argv[2] || 'build');

function walk(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
}

let changed = 0;
for (const file of walk(buildDir)) {
  if (!file.endsWith('.md') && !file.endsWith('.txt')) continue;
  const text = fs.readFileSync(file, 'utf8');
  if (!text.includes('pathname:///')) continue;
  fs.writeFileSync(file, text.replaceAll('pathname:///', `${SITE}/`));
  changed++;
}
console.log(`[fix-markdown-links] Rewrote pathname:/// links in ${changed} file(s).`);
