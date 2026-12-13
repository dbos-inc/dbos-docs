// Wraps the doc content with links to the page's Markdown version, which
// docusaurus-plugin-llms generates at <permalink>.md for every doc. The
// rel="alternate" link also lets agents that read the HTML find the Markdown.
import React, {useState} from 'react';
import Content from '@theme-original/DocItem/Content';
import Head from '@docusaurus/Head';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import styles from './styles.module.css';

// docusaurus-plugin-llms writes /foo.md for /foo, and also for a folder index doc
// whose permalink is /foo/. The site root becomes /index.md.
function markdownPath(permalink) {
  const route = permalink.replace(/\/+$/, '');
  return `${route === '' ? '/index' : route}.md`;
}

function CopyMarkdownButton({href}) {
  const [status, setStatus] = useState('idle');
  const onClick = async () => {
    try {
      const response = await fetch(href);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await navigator.clipboard.writeText(await response.text());
      setStatus('copied');
    } catch (e) {
      setStatus('failed');
    }
    setTimeout(() => setStatus('idle'), 2000);
  };
  const label = status === 'copied' ? 'Copied!' : status === 'failed' ? 'Copy failed' : 'Copy as Markdown';
  return (
    <button type="button" className={styles.action} onClick={onClick}>
      {label}
    </button>
  );
}

export default function ContentWrapper(props) {
  const {metadata} = useDoc();
  const href = markdownPath(metadata.permalink);
  return (
    <>
      <Head>
        <link rel="alternate" type="text/markdown" href={href} />
      </Head>
      <div className={styles.actions}>
        <a className={styles.action} href={href} target="_blank" rel="noopener">
          View as Markdown
        </a>
        <CopyMarkdownButton href={href} />
      </div>
      <Content {...props} />
    </>
  );
}
