// Import the original mapper
import MDXComponents from '@theme-original/MDXComponents';

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

import {LargeTabs, LargeTabItem} from '@site/src/components/LargeTabs';
import { CardLink, IndexCardLink, IndexCardLarge, HtmlToReactNode, NarrowCardLink } from '@site/src/components/CardComponents';
import { BrowserWindow, IframeWindow } from '@site/src/components/BrowserWindow';
import PageActions from '@site/src/components/PageActions';

// A "# Title" written in a doc's Markdown renders here, so put the page actions below it.
// (Titles from front matter get theirs in src/theme/DocItem/Content.)
function H1(props) {
  return (
    <>
      <MDXComponents.h1 {...props} />
      <PageActions />
    </>
  );
}

export default {
  // Re-use the default mapping
  ...MDXComponents,

  h1: H1,

  Tabs,
  TabItem,

  BrowserWindow,
  IframeWindow,
  CardLink,
  IndexCardLink,
  IndexCardLarge,
  HtmlToReactNode,
  NarrowCardLink,
  LargeTabItem,
  LargeTabs,
};