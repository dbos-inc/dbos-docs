// @ts-check
// Note: type annotations allow type checking and IDEs autocompletion
import {themes as prismThemes} from 'prism-react-renderer';
import path from 'path';
import fse from 'fs-extra';
import fs from 'fs';

function CopyMarkdownPlugin(context, options) {
  return {
    name: 'copy-markdown-plugin',
    async postBuild({ outDir }) {
      const docsSrc = path.join(__dirname, 'docs');
      const docsDest = outDir; // Strip the /docs part

      // Recursively copy .md files from /docs to /build/docs
      fse.copySync(docsSrc, docsDest, {
        filter: (src) => src.endsWith('.md') || fs.lstatSync(src).isDirectory(),
      });

      console.log('Markdown files copied to build output.');
    },
  };
}

async function pluginLlmsTxt(context) {
  return {
    name: "llms-txt-plugin",

    postBuild: async ({ routes, outDir }) => {
      // we need to dig down several layers:
      // find PluginRouteConfig marked by plugin.name === "docusaurus-plugin-content-docs"
      const docsPluginRouteConfig = routes.filter(
        (route) => route.plugin.name === "docusaurus-plugin-content-docs"
      )[0];

      // docsPluginRouteConfig has a routes property has a record with the path "/" that contains all docs routes.
      const allDocsRouteConfig = docsPluginRouteConfig.routes?.filter(
        (route) => route.path === '/'
      )[0];

      // A little type checking first
      if (!allDocsRouteConfig?.props?.version) {
        return;
      }

      // this route config has a `props` property that contains the current documentation.
      const currentVersionDocsRoutes = (
        allDocsRouteConfig.props.version
      ).docs;

      const dbosDocBase = "https://docs.dbos.dev";
      // for every single docs route we now parse a path (which is the key) and a title
      const docsRecords = Object.entries(currentVersionDocsRoutes).map(([path, record]) => {
        return `- [${record.title}](${dbosDocBase}/${path}.md): ${record.description}`;
      });

      // Build up llms.txt file
      const llmsTxt = `# DBOS Documentation\n\n## Docs\n\n${docsRecords.join("\n")}`;

      // Write llms.txt file
      const llmsTxtPath = path.join(outDir, "llms.txt");
      await fs.promises.writeFile(llmsTxtPath, llmsTxt);
    },
  };
}

/** @type {import('@docusaurus/types').Config} */
const config = {
  title: 'DBOS Docs',
  favicon: 'img/favicon.ico',

  // Set the production url of your site here
  url: 'https://docs.dbos.dev',
  // Set the /<baseUrl>/ pathname under which your site is served
  // For GitHub pages deployment, it is often '/<projectName>/'
  baseUrl: '/',

  trailingSlash: false,

  // GitHub pages deployment config.
  // If you aren't using GitHub pages, you don't need these.
  organizationName: 'dbos-inc', // Usually your GitHub org/user name.
  projectName: 'dbos-docs', // Usually your repo name.
  deploymentBranch: 'gh-pages',

  markdown: {
    hooks: {
      onBrokenMarkdownLinks: 'warn',
      onBrokenMarkdownImages: 'warn',
    }
  },
  onBrokenLinks: 'throw',

  // Even if you don't use internalization, you can use this field to set useful
  // metadata like html lang. For example, if your site is Chinese, you may want
  // to replace "en" with "zh-Hans".
  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  // Both analytics plugins split themselves the same way: an inline head
  // snippet defines the global, and a separate client module dereferences it on
  // every navigation without a guard. Content blockers recognize and strip the
  // snippets, so the trackers throw into React and the error boundary renders
  // "This page crashed" -- "_paq is not defined" for Matomo, "Cannot read
  // properties of undefined (reading 'capture')" for PostHog. Seed both globals
  // so a blocked tracker costs us analytics instead of the page.
  //
  // The shapes here are what each vendor snippet expects to find, so seeding is
  // invisible when the snippet does run: it augments the same array in place.
  // PostHog additionally needs a callable `capture`, which its snippet then
  // replaces with the real queueing stub. Only production builds load either
  // plugin, so all of this is inert in `npm start`.
  headTags: [
    {
      tagName: 'script',
      attributes: {},
      innerHTML: [
        'window._paq = window._paq || [];',
        'window.posthog = window.posthog || [];',
        'if (!window.posthog.capture) { window.posthog.capture = function () {}; }',
      ].join('\n'),
    },
  ],

  plugins: [
    [
      'docusaurus-plugin-llms',
      {
        title: 'DBOS Documentation',
        generateLLMsTxt: true,
        generateLLMsFullTxt: true,
        generateMarkdownFiles: true,
        includeBlog: false,
        pathTransformation: { ignorePaths: ['docs'] },
        preserveComponents: ['LargeTabItem'],
      },
    ],
    'docusaurus-plugin-matomo',
    require.resolve('./src/plugins/conductor-release-feed'),
    [
      '@docusaurus/plugin-client-redirects',
      {
        redirects: [
          {
            from: '/explanations/transact-enterprise',
            to: '/enterprise-extensions',
          },
          {
            from: '/getting-started/quickstart',
            to: '/quickstart',
          },
          {
            from: '/python/tutorials/database-connection',
            to: '/python/reference/configuration',
          },
          {
            from: '/golang/reference/client',
            to: '/golang/reference/dbos-context',
          },
          {
            from: '/explanations/core-concepts',
            to: '/',
          },
          {
            from: '/tutorials/scheduled-workflows',
            to: '/python/tutorials/scheduled-workflows',
          },
          {
            from: '/tutorials/workflow-tutorial',
            to: '/typescript/tutorials/workflow-tutorial',
          },
          {
            from: '/getting-started/quickstart-programming',
            to: '/',
          },
          {
            from: '/getting-started/quickstart-tt-debugger',
            to: '/',
          },
          {
            from: '/python/reference/task_queues',
            to: '/python/reference/queues',
          },
          {
            from: '/python/examples/reliable-ai-agent',
            to: '/python/examples/customer-service',
          },
          {
            from: '/python/tutorials/integrating-dbos',
            to: '/python/integrating-dbos',
          },
          {
            from: '/typescript/tutorials/integrating-dbos',
            to: '/typescript/integrating-dbos',
          },
          {
            from: '/python/examples/scheduled-reminders',
            to: '/why-dbos',
          },
          {
            from: '/production/mcp',
            to: '/integrations/mcp',
          },
          {
            from: '/explanations/why-dbos-agents',
            to: '/ai/ai-quickstart',
          },
        ],
        // Conductor docs moved from /production to /conductor, and DBOS Cloud docs
        // moved from /cloud-tutorials and /production/dbos-cloud to /conductor/reference/dbos-cloud.
        createRedirects(existingPath) {
          if (existingPath.startsWith('/conductor/reference/dbos-cloud')) {
            return ['/cloud-tutorials', '/production/dbos-cloud'].map((oldPrefix) =>
              existingPath.replace('/conductor/reference/dbos-cloud', oldPrefix),
            );
          }
          const movedFromProduction = {
            '/conductor/overview': '/production/conductor',
            '/conductor/workflow-management': '/production/workflow-management',
            '/conductor/retention': '/production/retention',
            '/conductor/metrics': '/production/metrics',
            '/conductor/alerting': '/production/alerting',
            '/conductor/autoscaling': '/production/autoscaling',
            '/conductor/permissions': '/production/permissions',
            '/conductor/audit-logs': '/production/audit-logs',
            '/conductor/self-hosting/hosting-conductor': '/production/hosting-conductor',
            '/conductor/self-hosting/hosting-conductor-with-kubernetes': '/production/hosting-conductor-with-kubernetes',
            '/conductor/reference/conductor-api': '/production/conductor-api',
            '/conductor/reference/dbosctl': '/production/dbosctl',
          };
          if (movedFromProduction[existingPath]) {
            return [movedFromProduction[existingPath]];
          }
          return undefined;
        },
      },
    ],
    [
      "posthog-docusaurus",
      {
        apiKey: "phc_vKGgPmFevFB3QVyqZdIZeNqcWAPqk3i3mDhwGqwk6nP", // This is our "Production" project
        appUrl: "https://d2j9bas80r5yfz.cloudfront.net", // Using our CloudFront proxy
        enableInDevelopment: false,
      },
    ],
    [
      "@stackql/docusaurus-plugin-hubspot",
      {
        hubId: 45237820,
        async: true,
        defer: true,
      },
    ],
  ],

  presets: [
    [
      'classic',
      /** @type {import('@docusaurus/preset-classic').Options} */
      ({
        docs: {
          routeBasePath: '/',
          sidebarPath: require.resolve('./sidebars.js'),
        },
        theme: {
          customCss: require.resolve('./src/css/custom.css'),
        },
      }),
    ],
  ],

  themeConfig:
    /** @type {import('@docusaurus/preset-classic').ThemeConfig} */
    ({
      // Replace with your project's social card
      image: 'img/social-card.jpg',
      navbar: {
        title: '',
        logo: {
          alt: 'DBOS Logo',
          src: 'img/dbos-logo.png',
          srcDark: 'img/dbos-logo-dark.png',
          href: 'https://dbos.dev',
        },
        items: [
          {
            type: 'docSidebar',
            sidebarId: 'tutorialSidebar',
            position: 'left',
            label: 'Docs',
          },
          {
            to: 'quickstart',
            position: 'left',
            label: 'Quickstart',
          },
          {
            to: 'examples',
            label: 'Examples',
            position: 'left',
          },
          {
            to: 'ai/ai-quickstart',
            label: 'AI Agents',
            position: 'left',
          },
          {
            type: 'search',
            position: 'right',
          },
          {
            to: 'https://console.dbos.dev/login-redirect',
            label: 'DBOS Console',
            position: 'right',
            className: 'dbos-button-blue',
          },
          {
            href: 'https://github.com/dbos-inc',
            position: 'right',
            className: 'header-github-link',
            'aria-label': 'GitHub repository',
          },
        ],
        hideOnScroll: false,
      },
      docs: {
        sidebar: {
          hideable: true,
          autoCollapseCategories: false,
        }
      },
      footer: {
        style: 'light',
        links: [
          {
            title: 'Follow Us',
            items: [
              {
                label: 'LinkedIn',
                href: 'https://www.linkedin.com/company/dbos-inc/',
              },
              {
                label: 'Bluesky',
                href: 'https://bsky.app/profile/dbos.dev',
              },
              {
                label: 'Twitter/X',
                href: 'https://x.com/DBOS_Inc',
              },
            ],
          },
          {
            title: 'Learn More',
            items: [
              {
                label: 'Blog',
                href: 'https://www.dbos.dev/blog',
              },
              {
                label: 'About',
                href: 'https://www.dbos.dev/about'
              }
            ]
          },
          {
            title: 'Questions or Comments?',
            items: [
              {
                label: 'Chat with us on Discord',
                href: 'https://discord.gg/fMwQjeW5zg',
              },
              {
                label: 'Write to us at contact@dbos.dev',
                href: 'mailto:contact@dbos.dev',
              },
            ],
          },
        ],
        copyright: `Copyright © ${new Date().getFullYear()} DBOS, Inc. | <a href="https://www.dbos.dev/privacy" target=_blank>Privacy Policy</a>`,
        logo: {
          alt: 'DBOS Logo',
          src: 'img/dbos-logo.png',
          srcDark: 'img/dbos-logo-dark.png',
          href: 'https://dbos.dev',
          width: 100,
        },
      },
      prism: {
        additionalLanguages: ['bash', 'java', 'promql'],
        theme: {
          ...prismThemes.okaidia,
          styles: [
            ...prismThemes.okaidia.styles,
            {
              types: ['punctuation'],
              languages: ['python', 'bash'],
              style: {
                color: 'rgb(199, 146, 234)', // Change this to your desired color
              },
            },
          ],
        },
      },
      tableOfContents: {
        maxHeadingLevel:5,
      },
      algolia: {
        // The application ID provided by Algolia
        appId: 'UY2VKOMIL2',

        // Public API key: it is safe to commit it
        apiKey: '283b0ed33db1f1f2a1955ba0aa83671f',

        indexName: 'dbos',

        // Optional: see doc section below
        contextualSearch: true,

        // Optional: Specify domains where the navigation should occur through window.location instead on history.push. Useful when our Algolia config crawls multiple documentation sites and we want to navigate with window.location.href to them.
        // externalUrlRegex: 'docs\\.dbos\\.dev',

        // Optional: Replace parts of the item URLs from Algolia. Useful when using the same search index for multiple deployments using a different baseUrl. You can use regexp or string in the `from` param. For example: localhost:3000 vs myCompany.com/docs
        // replaceSearchResultPathname: {
        //   from: '/docs/', // or as RegExp: /\/docs\//
        //   to: '/',
        // },

        // Optional: Algolia search parameters
        searchParameters: {},

        // Optional: path for search page that enabled by default (`false` to disable it)
        searchPagePath: 'search',

        //... other Algolia params
      },
      matomo: {
        matomoUrl: 'https://dbosdev.matomo.cloud/',
        siteId: '1',
        phpLoader: 'matomo.php',
        jsLoader: 'matomo.js',
      },
    }),
    scripts: [
      {
        src: '/scripts/reb2b.js',
      },
    ]
};

module.exports = config;
