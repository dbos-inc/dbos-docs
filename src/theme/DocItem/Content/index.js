// Renders the doc body like the original theme component, with the page actions right below
// a title that comes from front matter, and a rel="alternate" link to the Markdown version so
// agents that read the HTML can find it. Titles written as "# Title" in the Markdown get their
// actions from the MDX h1 in src/theme/MDXComponents.js.
//
// Based on @docusaurus/theme-classic/lib/theme/DocItem/Content (Docusaurus 3.10).
import React from 'react';
import clsx from 'clsx';
import Head from '@docusaurus/Head';
import {ThemeClassNames} from '@docusaurus/theme-common';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import Heading from '@theme/Heading';
import MDXContent from '@theme/MDXContent';
import PageActions, {markdownPath} from '@site/src/components/PageActions';

export default function DocItemContent({children}) {
  const {metadata, frontMatter, contentTitle} = useDoc();
  const hasContentTitle = typeof contentTitle !== 'undefined';
  // Same rule as the original: render a "synthetic" title from front matter unless it's
  // hidden or the Markdown has its own H1.
  const syntheticTitle = !frontMatter.hide_title && !hasContentTitle ? metadata.title : null;
  return (
    <div className={clsx(ThemeClassNames.docs.docMarkdown, 'markdown')}>
      <Head>
        <link rel="alternate" type="text/markdown" href={markdownPath(metadata.permalink)} />
      </Head>
      {syntheticTitle && (
        <header>
          <Heading as="h1">{syntheticTitle}</Heading>
          <PageActions />
        </header>
      )}
      {/* A page with no visible title still gets its actions, at the top. */}
      {!syntheticTitle && !hasContentTitle && <PageActions />}
      <MDXContent>{children}</MDXContent>
    </div>
  );
}
