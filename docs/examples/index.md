---
title: DBOS Examples
description: Example applications built with DBOS, including AI agents, human-in-the-loop approval, document pipelines, queue workers, and fault-tolerant checkout.
pagination_next: null
pagination_prev: null
---

# Featured Examples

import { FaHackerNews, FaSlack, FaForwardFast, FaPerson } from "react-icons/fa6";
import { HiMiniQueueList } from "react-icons/hi2";
import { BiAddToQueue } from "react-icons/bi";
import { MdOutlineShoppingCart } from "react-icons/md";
import { SiApachekafka } from "react-icons/si";
import { IoEarth } from "react-icons/io5";
import { RiCalendarScheduleLine } from "react-icons/ri";
import { IoIosChatboxes } from "react-icons/io";
import { PiFileMagnifyingGlassBold } from "react-icons/pi";
import { RiCustomerService2Line } from "react-icons/ri";
import { TbClock2 } from "react-icons/tb";
import { VscGraphLine } from "react-icons/vsc";
import { FiInbox } from "react-icons/fi";
import { GiHoneypot, GiBinoculars } from "react-icons/gi";

  <section className="row list">
  <CardLink
    label="Durable Scouts"
    href="python/examples/scouts"
    description="Use DBOS durable objects to build always-on AI agents that watch Hacker News for you."
    icon={<GiBinoculars color="white" size={50}/>}
    language="python"
  />
  <CardLink
    label="Hacker News Research Agent"
    href="python/examples/hacker-news-agent"
    description="Use DBOS to build an AI deep research agent searching Hacker News."
    icon={<FaHackerNews color="white" size={50} />}
    language={["python", "typescript"]}
  />
  <CardLink
    label="Document Ingestion Pipeline"
    href="python/examples/document-detective"
    description="Use DBOS to build a reliable and scalable document ingestion pipeline."
    icon={<PiFileMagnifyingGlassBold  color="white" size={50}/>}
    language="python"
  />
  <CardLink
    label="Queue Worker"
    href="python/examples/queue-worker"
    description="Learn how to run DBOS workflows in their own service and enqueue and manage them from other services"
    icon={<BiAddToQueue color="white" size={50}/>}
    language={["python", "typescript"]}
  />
  <CardLink
    label="Human-in-the-Loop"
    href="python/examples/agent-inbox"
    description="Use DBOS to build reliable human-in-the-loop for AI agents."
    icon={<FaPerson color="white" size={50}/>}
    language="python"
  />
  <CardLink
    label="Transactional Outbox"
    href="python/examples/outbox"
    description="Use workflows to atomically update multiple systems."
    icon={<FiInbox color="white" size={50}/>}
    language="python"
  />
  <CardLink
    label="Advanced Queue Patterns"
    href="python/examples/queue-patterns"
    description="Learn how to implement advanced queue patterns like fair queueing, rate limiting, and debouncing with DBOS."
    icon={<HiMiniQueueList  color="white" size={50}/>}
    language="python"
  />
  <CardLink
    label="Fault-Tolerant Checkout"
    href="python/examples/widget-store"
    description="Use DBOS to build an online store that's resilient to any failure."
    icon={<MdOutlineShoppingCart color="white" size={50}/>}
    language={["python", "typescript", "go", "java"]}
    hrefByLanguage={{
      python: "python/examples/widget-store",
      typescript: "typescript/examples/checkout-tutorial",
      go: "golang/examples/widget-store",
      java: "java/examples/widget-store",
    }}
  />
  <CardLink
    label="Durable Honey Badger"
    href="typescript/examples/durable-honey-badger"
    description="Play a pixel-art maze game built on durable workflows, and rewind the workflow when a cobra gets you."
    icon={<GiHoneypot color="white" size={50}/>}
    language="typescript"
  />
  <CardLink
    label="Reliable Customer Service Agent"
    href="python/examples/customer-service"
    description="Use DBOS and LangGraph to build a reliable AI-powered customer service agent."
    icon={<RiCustomerService2Line color="white" size={50}/>}
    language="python"
  />
    <CardLink
    label="CI/CD Slackbot"
    href="python/examples/deploy-tracker-slackbot"
    description="Use DBOS to build a reliable Slackbot that manages CI/CD pipelines and tracks their progress."
    icon={<FaSlack color="white" size={50}/>}
    language="python"
  />
  <CardLink
    label="S3Mirror"
    href="python/examples/s3mirror"
    description="Use DBOS to quickly and reliably transfer data between S3 Buckets."
    icon={<FaForwardFast color="white" size={50}/>}
    language="python"
  />
  </section>
