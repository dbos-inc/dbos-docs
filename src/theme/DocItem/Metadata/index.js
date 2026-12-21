// Lets a doc set `title_meta` in its front matter to give search engines and browser tabs a
// more specific title than the one shown on the page and in the sidebar. Docusaurus supports
// `title_meta` for blog posts but not for docs.
//
// Based on @docusaurus/theme-classic/lib/theme/DocItem/Metadata (Docusaurus 3.10).
import React from 'react';
import {PageMetadata} from '@docusaurus/theme-common';
import {useDoc} from '@docusaurus/plugin-content-docs/client';

export default function DocItemMetadata() {
  const {metadata, frontMatter, assets} = useDoc();
  return (
    <PageMetadata
      title={frontMatter.title_meta ?? metadata.title}
      description={metadata.description}
      keywords={frontMatter.keywords}
      image={assets.image ?? frontMatter.image}
    />
  );
}
