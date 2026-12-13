// Generates a structured llms.txt (https://llmstxt.org/) at build time.
//
// docusaurus-plugin-llms still generates llms-full.txt and the per-page .md files;
// this plugin replaces only its flat llms.txt index. Docs are grouped into topic and
// per-SDK sections, in sidebar order, and get language-specific link labels (for
// example "Python Durable Workflows") without changing any page's visible title.
// Every doc in the docs plugin is listed exactly once: docs that match no rule land
// in "Other Documentation", so coverage never silently drops.

const path = require('path');
const fs = require('fs');

const SITE = 'https://docs.dbos.dev';

const LANGUAGES = [
  { dir: 'python', name: 'Python', repo: 'https://github.com/dbos-inc/dbos-transact-py' },
  { dir: 'typescript', name: 'TypeScript', repo: 'https://github.com/dbos-inc/dbos-transact-ts' },
  { dir: 'golang', name: 'Go', repo: 'https://github.com/dbos-inc/dbos-transact-golang' },
  { dir: 'java', name: 'Java', repo: 'https://github.com/dbos-inc/dbos-transact-java' },
  { dir: 'rust', name: 'Rust', repo: 'https://github.com/dbos-inc/dbos-transact-rust' },
];

// Section headings, in output order.
const SECTIONS = [
  'Get Started',
  'AI-Assisted Development',
  'Architecture and Core Concepts',
  ...LANGUAGES.map((l) => l.name),
  'Building Durable AI Agents',
  'Deploying to Production',
  'DBOS Enterprise Extensions',
  'DBOS Conductor',
  'Integrations',
  'Example Applications',
  'API References',
  'Troubleshooting',
  'Other Documentation',
];

// Language-specific labels for pages whose titles are generic ("Workflows", "Steps").
// Keyed by the doc id with the language directory removed.
const LANGUAGE_LABELS = {
  'programming-guide': (l) => `Learn DBOS ${l}`,
  'integrating-dbos': (l) => `Add DBOS to an Existing ${l} App`,
  prompting: (l) => `AI-Assisted ${l} Development`,
  'tutorials/workflow-tutorial': (l) => `${l} Durable Workflows`,
  'tutorials/step-tutorial': (l) => `${l} Workflow Steps and Retries`,
  'tutorials/queue-tutorial': (l) => `${l} Durable Task Queues`,
  'tutorials/scheduled-workflows': (l) => `${l} Workflow Scheduling and Cron Jobs`,
  'tutorials/workflow-communication': (l) => `${l} Workflow Communication (Messages, Events, and Streams)`,
  'tutorials/workflow-management': (l) => `${l} Workflow Management (List, Cancel, Resume, Fork)`,
  'tutorials/upgrading-workflows': (l) => `Upgrading ${l} Workflow Code`,
  'tutorials/testing': (l) => `Testing ${l} DBOS Apps`,
  'reference/configuration': (l) => `${l} SDK Configuration`,
};

// Version upgrade guides ("Upgrading to 3.0") read better with the SDK as a suffix.
const UPGRADE_GUIDE = 'upgrading';

function classify(id) {
  for (const lang of LANGUAGES) {
    if (id === `${lang.dir}/prompting`) return 'AI-Assisted Development';
    if (id.startsWith(`${lang.dir}/reference/`)) return 'API References';
    if (id.startsWith(`${lang.dir}/examples/`)) return 'Example Applications';
    if (id.startsWith(`${lang.dir}/`)) return lang.name;
  }
  if (id === 'index' || id === 'quickstart' || id === 'why-dbos') return 'Get Started';
  if (id === 'develop-with-ai' || id === 'integrations/mcp') return 'AI-Assisted Development';
  if (id === 'architecture' || id.startsWith('explanations/')) return 'Architecture and Core Concepts';
  if (id.startsWith('ai/')) return 'Building Durable AI Agents';
  if (id.startsWith('production/')) return 'Deploying to Production';
  if (id === 'enterprise-extensions') return 'DBOS Enterprise Extensions';
  if (id.startsWith('conductor/')) return 'DBOS Conductor';
  if (id.startsWith('integrations/')) return 'Integrations';
  if (id.startsWith('examples/')) return 'Example Applications';
  if (id === 'faq') return 'Troubleshooting';
  return 'Other Documentation';
}

function mentionsLanguage(title, lang) {
  const names = lang.name === 'Go' ? ['Go', 'Golang'] : [lang.name];
  return names.some((n) => new RegExp(`\\b${n}\\b`, 'i').test(title));
}

function labelFor(doc) {
  const title = doc.title.trim();
  for (const lang of LANGUAGES) {
    const prefix = `${lang.dir}/`;
    if (!doc.id.startsWith(prefix)) continue;
    const rest = doc.id.slice(prefix.length);
    if (LANGUAGE_LABELS[rest]) return LANGUAGE_LABELS[rest](lang.name);
    if (rest === UPGRADE_GUIDE) return `${title} (DBOS ${lang.name})`;
    if (rest.startsWith('reference/')) return `${lang.name} API Reference: ${title}`;
    if (mentionsLanguage(title, lang)) return title;
    if (rest.startsWith('examples/')) return `${title} (${lang.name} Example)`;
    return `${title} in ${lang.name}`;
  }
  if (doc.id.startsWith('conductor/reference/dbos-cloud/')) {
    return /cloud/i.test(title) ? title : `DBOS Cloud: ${title}`;
  }
  if (doc.id.startsWith('conductor/') && !/conductor/i.test(title)) {
    return `Conductor ${title}`;
  }
  return title;
}

// Docusaurus derives a description from the first paragraph when front matter has none.
// Turn it into one plain-text line, and drop it when it is admonition or JSX residue.
function summaryFor(doc) {
  let d = (doc.description || '').replace(/\s+/g, ' ').trim();
  if (!d || d.startsWith(':::') || d.startsWith('<') || d.startsWith('import ')) return '';
  d = d
    .replace(/<[^>]+>/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__/g, '')
    .trim();
  if (d.length > 220) {
    d = d.slice(0, 220).replace(/\s+\S*$/, '') + '...';
  }
  return d;
}

// docusaurus-plugin-llms writes /foo.md for /foo, and also for a folder index doc
// whose permalink is /foo/. The site root becomes /index.md.
function markdownUrl(permalink) {
  const route = permalink.replace(/\/+$/, '');
  return `${SITE}${route === '' ? '/index' : route}.md`;
}

// Doc ids in sidebar order (depth first), each once.
function sidebarOrder(sidebars) {
  const order = [];
  const seen = new Set();
  const visit = (items) => {
    for (const item of items || []) {
      if ((item.type === 'doc' || item.type === 'ref') && !seen.has(item.id)) {
        seen.add(item.id);
        order.push(item.id);
      }
      if (item.type === 'category') {
        if (item.link?.type === 'doc' && !seen.has(item.link.id)) {
          seen.add(item.link.id);
          order.push(item.link.id);
        }
        visit(item.items);
      }
    }
  };
  for (const items of Object.values(sidebars || {})) visit(items);
  return order;
}

const HEADER = `# DBOS Documentation

> DBOS is an open-source, Postgres-native durable execution and workflow orchestration library for building reliable applications.

DBOS runs inside your application as a library and checkpoints workflow progress in Postgres. Interrupted workflows resume from the last completed step without repeating completed work. There is no separate orchestration server: DBOS needs only your application and a Postgres database. DBOS also provides durable queues, scheduled workflows, and workflow management APIs.

DBOS supports Python, TypeScript, Go, Java, and Rust. Every page linked below is Markdown. The full documentation is also available as a single file at ${SITE}/llms-full.txt.
`;

// Links prepended to a section, before its docs.
const EXTRA_LINKS = {
  'AI-Assisted Development': [
    '- [DBOS Agent Skills](https://github.com/dbos-inc/agent-skills): Open-source agent skills that teach coding agents such as Claude Code, Cursor, and Codex to build DBOS applications. Install with `npx skills add dbos-inc/agent-skills`.',
    '- [DBOS MCP Server on GitHub](https://github.com/dbos-inc/dbos-mcp): Source code for the MCP server that lets coding agents inspect and manage workflows through DBOS Conductor.',
  ],
  ...Object.fromEntries(
    LANGUAGES.map((l) => [
      l.name,
      [`- [DBOS ${l.name} SDK on GitHub](${l.repo}): Source code for DBOS Transact ${l.name}.`],
    ]),
  ),
};

function buildLlmsTxt(version) {
  const docsById = new Map(version.docs.map((d) => [d.id, d]));
  const ordered = sidebarOrder(version.sidebars).filter((id) => docsById.has(id));
  const inSidebar = new Set(ordered);
  for (const d of [...version.docs].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!inSidebar.has(d.id)) ordered.push(d.id);
  }

  const bySection = new Map(SECTIONS.map((s) => [s, []]));
  for (const id of ordered) {
    const doc = docsById.get(id);
    if (doc.unlisted || doc.frontMatter?.draft) continue;
    bySection.get(classify(id)).push(doc);
  }
  // List the central AI page first in its section, then the SDK pages and MCP.
  const ai = bySection.get('AI-Assisted Development');
  ai.sort((a, b) => (b.id === 'develop-with-ai') - (a.id === 'develop-with-ai'));

  const parts = [HEADER];
  for (const section of SECTIONS) {
    const docs = bySection.get(section);
    const extra = EXTRA_LINKS[section] || [];
    if (docs.length === 0 && extra.length === 0) continue;
    const lines = docs.map((doc) => {
      const summary = summaryFor(doc);
      return `- [${labelFor(doc)}](${markdownUrl(doc.permalink)})${summary ? `: ${summary}` : ''}`;
    });
    parts.push(`## ${section}\n\n${[...lines, ...extra].join('\n')}\n`);
  }
  return parts.join('\n');
}

module.exports = function llmsIndexPlugin() {
  return {
    name: 'llms-index-plugin',
    async postBuild({ outDir, plugins }) {
      const docsPlugin = plugins.find(
        (p) => p.name === 'docusaurus-plugin-content-docs' && (p.options?.id ?? 'default') === 'default',
      );
      const version = docsPlugin?.content?.loadedVersions?.find((v) => v.versionName === 'current');
      if (!version) {
        throw new Error('llms-index-plugin: could not find the current docs version');
      }
      await fs.promises.writeFile(path.join(outDir, 'llms.txt'), buildLlmsTxt(version));
      console.log('[llms-index-plugin] Generated llms.txt');
    },
  };
};
