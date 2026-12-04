---
toc_max_heading_level: 2
hide_table_of_contents: true
---

import InstallNode from '@site/docs/partials/_install_node.mdx';

# Get Started with DBOS

DBOS is a library for building reliable programs.
This guide shows you how to install and run it on your computer.

<LargeTabs groupId="language"  queryString="language">
<LargeTabItem value="python" label="Python">

:::tip
To teach your AI coding assistant to build with DBOS, try out [skills](./python/prompting.md) and [MCP](./integrations/mcp.md).
:::

<section className="row list">
<article className="col col--6">

#### 1. Create a Virtual Environment
Create and activate a Python virtual environment in a directory.
DBOS requires Python 3.10 or later.

</article>

<article className="col col--6">

<Tabs groupId="operating-systems" className="small-tabs">
<TabItem value="maclinux" label="macOS or Linux">
```shell
python3 -m venv dbos-app-starter/.venv
cd dbos-app-starter
source .venv/bin/activate
```
</TabItem>
<TabItem value="win-ps" label="Windows (PowerShell)">
```shell
python3 -m venv dbos-app-starter/.venv
cd dbos-app-starter
.venv\Scripts\activate.ps1
```
</TabItem>
<TabItem value="win-cmd" label="Windows (cmd)">
```shell
python3 -m venv dbos-app-starter/.venv
cd dbos-app-starter
.venv\Scripts\activate.bat
```
</TabItem>
</Tabs>

</article>
</section>

<section className="row list">
<article className="col col--6">

#### 2. Install and Initialize DBOS
Install DBOS and FastAPI (used by the example application).
Then initialize an example application.

</article>

<article className="col col--6">

```shell
pip install dbos 'fastapi[standard]'
dbos init --template dbos-app-starter
```

</article>
</section>


#### 3. Start Your App

<section className="row list">

<article className="col col--6">
Now, start your app!
</article>

<article className="col col--6">
```bash
python3 main.py
```
</article>

<article className="col col--6">
To see that your app is working, visit this URL in your browser: http://localhost:8000/

This app lets you test the reliability of DBOS for yourself.
Launch a durable workflow and watch it execute its three steps.
At any point, crash the app.
Then, restart it with `python3 main.py` and watch it seamlessly recover from where it left off.


Congratulations, you've run your first durable workflow with DBOS!

</article>

<article className="col col--6">
<BrowserWindow url="http://localhost:8000/">
<img src={require('@site/static/img/quickstart/python-app-starter.png').default} alt="DBOS Starter App" width="800" className="custom-img"/>
</BrowserWindow>
</article>

<article className="col col--6">
</article>

</section>

#### 4. Connect to DBOS Conductor and Enterprise Extensions

<section className="row list">

<article className="col col--6">
For production, DBOS offers two additions to the open-source library:

- [**DBOS Conductor**](./conductor/overview.md), the control plane for your durable workflows, providing distributed workflow recovery, observability, and management.
- [**DBOS Enterprise Extensions**](./explanations/transact-enterprise.md), advanced durable execution features such as sharding, suspending workflows, auto-upgrade, external storage, and workflow archiving.

All [commercial DBOS plans](https://www.dbos.dev/dbos-pricing) include both.

To connect your app to Conductor, first sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect).
</article>

<article className="col col--6">
</article>

<article className="col col--6">
Then, install [`dbosctl`](./conductor/reference/dbosctl.md), the Conductor command-line client.
On Windows, [download a release binary](https://github.com/dbos-inc/dbos-ctl/releases) instead.
</article>

<article className="col col--6">
```bash
curl -sSfL https://raw.githubusercontent.com/dbos-inc/dbos-ctl/main/install.sh | sh
```
</article>

<article className="col col--6">
Next, configure a `dbosctl` profile and log in.
`dbosctl login` prints a URL and a code for you to approve in your browser.
</article>

<article className="col col--6">
```bash
dbosctl config set dbos --managed
dbosctl login
```
</article>

<article className="col col--6">
Then, register your application with Conductor and create an API key.
The name you register must match your app's name in its DBOS configuration.
The key's secret is printed once and cannot be retrieved afterwards, so copy it now.
</article>

<article className="col col--6">
```bash
dbosctl app register dbos-app-starter
dbosctl api-key create dbos-app-starter-key
```
</article>

<article className="col col--6">
Next, install the DBOS Enterprise Extensions package, `dbos-enterprise`. It provides the connection to Conductor along with the advanced features.
</article>

<article className="col col--6">
```bash
pip install "dbos[enterprise]"
```
</article>

<article className="col col--6">
Finally, provide your API key to your app through the `DBOS_CONDUCTOR_KEY` environment variable, then restart it to connect it to Conductor.
</article>

<article className="col col--6">
```bash
export DBOS_CONDUCTOR_KEY=<your-api-key>
python3 main.py
```
</article>

<article className="col col--6">
Your app is now connected to Conductor!
You can view and manage its workflows from the [DBOS Console](https://console.dbos.dev).
</article>

<article className="col col--6">
<img src={require('@site/static/img/workflow-management/workflow-steps.png').default} alt="Conductor Workflow Steps" width="800" className="custom-img"/>
</article>

<article className="col col--6">
Next:

- Check out the [**DBOS programming guide**](./python/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./python/integrating-dbos.md) to make it reliable with just a few lines of code.
</article>

</section>

</LargeTabItem>

<LargeTabItem value="typescript" label="TypeScript">

:::tip
To teach your AI coding assistant to build with DBOS, try out [skills](./typescript/prompting.md) and [MCP](./integrations/mcp.md).
:::

<section className="row list">
<article className="col col--6">

#### 1. Initialize an Application
Initialize a starter application and enter its directory.
DBOS requires Node v20 or later.
</article>

<article className="col col--6">

```shell
npx @dbos-inc/create@latest --template dbos-node-starter
cd dbos-node-starter
```

</article>
</section>

<section className="row list">
<article className="col col--6">

#### 2. Build Your Application
Install dependencies, then build your application.

</article>

<article className="col col--6">

```shell
npm install
npm run build
```

</article>
</section>


#### 3. Start Your App

<section className="row list">

<article className="col col--6">
DBOS requires a Postgres database.
If you already have Postgres, you can set the `DBOS_SYSTEM_DATABASE_URL` environment variable to your connection string.
Otherwise, you can start Postgres in a Docker container with this command:
</article>

<article className="col col--6">
```bash
npx dbos postgres start
```
</article>

<article className="col col--6">
Now, start your app!

</article>

<article className="col col--6">
```bash
npm run start
```
</article>

<article className="col col--6">
To see that your app is working, visit this URL in your browser: http://localhost:3000/

This app lets you test the reliability of DBOS for yourself.
Launch a durable workflow and watch it execute its three steps.
At any point, crash the app.
Then, restart it with `npm run start` and watch it seamlessly recover from where it left off.


Congratulations, you've run your first durable workflow with DBOS!
</article>

<article className="col col--6">
<BrowserWindow url="http://localhost:3000/">
<img src={require('@site/static/img/quickstart/node-app-starter.png').default} alt="DBOS Starter App" width="800" className="custom-img"/>
</BrowserWindow>
</article>


</section>

#### 4. Connect to DBOS Conductor and Enterprise Extensions

<section className="row list">

<article className="col col--6">
For production, DBOS offers two additions to the open-source library:

- [**DBOS Conductor**](./conductor/overview.md), the control plane for your durable workflows, providing distributed workflow recovery, observability, and management.
- [**DBOS Enterprise Extensions**](./explanations/transact-enterprise.md), advanced durable execution features such as sharding, suspending workflows, auto-upgrade, external storage, and workflow archiving.

All [commercial DBOS plans](https://www.dbos.dev/dbos-pricing) include both.

To connect your app to Conductor, first sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect).
</article>

<article className="col col--6">
</article>

<article className="col col--6">
Then, install [`dbosctl`](./conductor/reference/dbosctl.md), the Conductor command-line client.
On Windows, [download a release binary](https://github.com/dbos-inc/dbos-ctl/releases) instead.
</article>

<article className="col col--6">
```bash
curl -sSfL https://raw.githubusercontent.com/dbos-inc/dbos-ctl/main/install.sh | sh
```
</article>

<article className="col col--6">
Next, configure a `dbosctl` profile and log in.
`dbosctl login` prints a URL and a code for you to approve in your browser.
</article>

<article className="col col--6">
```bash
dbosctl config set dbos --managed
dbosctl login
```
</article>

<article className="col col--6">
Then, register your application with Conductor and create an API key.
The name you register must match your app's name in its DBOS configuration.
The key's secret is printed once and cannot be retrieved afterwards, so copy it now.
</article>

<article className="col col--6">
```bash
dbosctl app register dbos-node-starter
dbosctl api-key create dbos-node-starter-key
```
</article>

<article className="col col--6">
Next, install the DBOS Enterprise Extensions package, `@dbos-inc/dbos-enterprise`. It provides the connection to Conductor along with the advanced features.
</article>

<article className="col col--6">
```bash
npm install @dbos-inc/dbos-enterprise
```
</article>

<article className="col col--6">
Finally, provide your API key to your app through the `DBOS_CONDUCTOR_KEY` environment variable, then restart it to connect it to Conductor.
</article>

<article className="col col--6">
```bash
export DBOS_CONDUCTOR_KEY=<your-api-key>
npm run start
```
</article>

<article className="col col--6">
Your app is now connected to Conductor!
You can view and manage its workflows from the [DBOS Console](https://console.dbos.dev).
</article>

<article className="col col--6">
<img src={require('@site/static/img/workflow-management/workflow-steps.png').default} alt="Conductor Workflow Steps" width="800" className="custom-img"/>
</article>

<article className="col col--6">
Next:

- Check out the [**DBOS programming guide**](./typescript/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./typescript/integrating-dbos.md) to make it reliable with just a few lines of code.
</article>

</section>

</LargeTabItem>

<LargeTabItem value="golang" label="Go">

:::tip
To teach your AI coding assistant to build with DBOS, try out [skills](./golang/prompting.md) and [MCP](./integrations/mcp.md).
:::

#### 1. Download an Application

<section className="row list">
<article className="col col--6">

Download an example application and enter its directory.
DBOS requires Go 1.26.0 or higher.
</article>

<article className="col col--6">

```shell
git clone https://github.com/dbos-inc/dbos-demo-apps.git
cd dbos-demo-apps/golang/dbos-go-starter
```
</article>
</section>

#### 2. Launch Postgres

<section className="row list">
<article className="col col--6">

DBOS requires a Postgres database.
If you already have Postgres, you can set the `DBOS_SYSTEM_DATABASE_URL` environment variable to your connection string.
Otherwise, you can install the DBOS Go CLI and use it to start Postgres in a Docker container:
</article>

<article className="col col--6">

```shell
go install github.com/dbos-inc/dbos-transact-golang/cmd/dbos@latest
dbos postgres start
export DBOS_SYSTEM_DATABASE_URL=postgres://postgres:dbos@localhost:5432/dbos_go_starter
```
</article>
</section>

#### 3. Start Your App

<section className="row list">

<article className="col col--6">
Now, download dependencies and start your app!
</article>

<article className="col col--6">

```bash
go mod tidy
go run main.go
```
</article>
</section>

<section className="row list">
<article className="col col--6">
To see that your app is working, visit this URL in your browser: http://localhost:8080/

This app lets you test the reliability of DBOS for yourself. Launch a durable workflow and watch it execute its three steps. At any point, crash the app. Then, restart it with `go run main.go` and watch it seamlessly recover from where it left off.

Congratulations, you've run your first durable workflow with DBOS!
</article>

<article className="col col--6">
<BrowserWindow url="http://localhost:8080/">
<img src={require('@site/static/img/quickstart/go-app-starter.png').default} alt="DBOS Starter App" width="800" className="custom-img"/>
</BrowserWindow>
</article>
</section>

#### 4. Connect to DBOS Conductor and Enterprise Extensions

<section className="row list">

<article className="col col--6">
For production, DBOS offers two additions to the open-source library:

- [**DBOS Conductor**](./conductor/overview.md), the control plane for your durable workflows, providing distributed workflow recovery, observability, and management.
- [**DBOS Enterprise Extensions**](./explanations/transact-enterprise.md), advanced durable execution features such as sharding, suspending workflows, auto-upgrade, external storage, and workflow archiving.

All [commercial DBOS plans](https://www.dbos.dev/dbos-pricing) include both.

To connect your app to Conductor, first sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect).
</article>

<article className="col col--6">
</article>

<article className="col col--6">
Then, install [`dbosctl`](./conductor/reference/dbosctl.md), the Conductor command-line client.
On Windows, [download a release binary](https://github.com/dbos-inc/dbos-ctl/releases) instead.
</article>

<article className="col col--6">
```bash
curl -sSfL https://raw.githubusercontent.com/dbos-inc/dbos-ctl/main/install.sh | sh
```
</article>

<article className="col col--6">
Next, configure a `dbosctl` profile and log in.
`dbosctl login` prints a URL and a code for you to approve in your browser.
</article>

<article className="col col--6">
```bash
dbosctl config set dbos --managed
dbosctl login
```
</article>

<article className="col col--6">
Then, register your application with Conductor and create an API key.
The name you register must match your app's name in its DBOS configuration.
The key's secret is printed once and cannot be retrieved afterwards, so copy it now.
</article>

<article className="col col--6">
```bash
dbosctl app register dbos-go-starter
dbosctl api-key create dbos-go-starter-key
```
</article>

<article className="col col--6">
The starter app already imports `go.dbos.dev/dbos-enterprise-go`, the DBOS Enterprise Extensions package, which provides the connection to Conductor along with the advanced features.
</article>

<article className="col col--6">
</article>

<article className="col col--6">
Finally, provide your API key to your app through the `DBOS_CONDUCTOR_KEY` environment variable, then restart it to connect it to Conductor.
</article>

<article className="col col--6">
```bash
export DBOS_CONDUCTOR_KEY=<your-api-key>
go run main.go
```
</article>

<article className="col col--6">
Your app is now connected to Conductor!
You can view and manage its workflows from the [DBOS Console](https://console.dbos.dev).
</article>

<article className="col col--6">
<img src={require('@site/static/img/workflow-management/workflow-steps.png').default} alt="Conductor Workflow Steps" width="800" className="custom-img"/>
</article>

<article className="col col--6">
Next:

- Check out the [**DBOS programming guide**](./golang/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./golang/integrating-dbos.md) to make it reliable with just a few lines of code.
</article>

</section>

</LargeTabItem>

<LargeTabItem value="java" label="Java">

:::tip
To teach your AI coding assistant to build with DBOS, try out [skills](./java/prompting.md) and [MCP](./integrations/mcp.md).
:::

#### 1. Download an Application

<section className="row list">
<article className="col col--6">

Download an example application and enter its directory.
DBOS requires Java 17 or higher.
</article>

<article className="col col--6">

```shell
git clone https://github.com/dbos-inc/dbos-demo-apps.git
cd dbos-demo-apps/java/dbos-starter
```
</article>
</section>

#### 2. Launch Postgres

<section className="row list">
<article className="col col--6">

DBOS requires a Postgres database.
If you already have Postgres, you can set the `DBOS_SYSTEM_JDBC_URL` environment variable to your connection string.
Otherwise, you can start Postgres in a Docker container and set environment variables with these commands:
</article>

<article className="col col--6">

```shell
docker run -d --name dbos-postgres -e POSTGRES_PASSWORD=dbos -p 5432:5432 postgres:17
export PGUSER=postgres
export PGPASSWORD=dbos
export DBOS_SYSTEM_JDBC_URL=jdbc:postgresql://localhost:5432/dbos_java_starter
```
</article>
</section>

#### 3. Start Your App

<section className="row list">

<article className="col col--6">
Now, start your app!
</article>

<article className="col col--6">
```bash
./gradlew run
```
</article>

<article className="col col--6">
To see that your app is working, visit this URL in your browser: http://localhost:7070/

This app lets you test the reliability of DBOS for yourself.
Launch a durable workflow and watch it execute its three steps.
At any point, crash the app.
Then, restart it with `./gradlew run` and watch it seamlessly recover from where it left off.


Congratulations, you've run your first durable workflow with DBOS!
</article>

<article className="col col--6">
<BrowserWindow url="http://localhost:7070/">
<img src={require('@site/static/img/quickstart/java-app-starter.png').default} alt="DBOS Starter App" width="800" className="custom-img"/>
</BrowserWindow>
</article>

<article className="col col--6">
</article>

</section>

#### 4. Connect to DBOS Conductor and Enterprise Extensions

<section className="row list">

<article className="col col--6">
For production, DBOS offers two additions to the open-source library:

- [**DBOS Conductor**](./conductor/overview.md), the control plane for your durable workflows, providing distributed workflow recovery, observability, and management.
- [**DBOS Enterprise Extensions**](./explanations/transact-enterprise.md), advanced durable execution features such as sharding, suspending workflows, auto-upgrade, external storage, and workflow archiving.

All [commercial DBOS plans](https://www.dbos.dev/dbos-pricing) include both.

To connect your app to Conductor, first sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect).
</article>

<article className="col col--6">
</article>

<article className="col col--6">
Then, install [`dbosctl`](./conductor/reference/dbosctl.md), the Conductor command-line client.
On Windows, [download a release binary](https://github.com/dbos-inc/dbos-ctl/releases) instead.
</article>

<article className="col col--6">
```bash
curl -sSfL https://raw.githubusercontent.com/dbos-inc/dbos-ctl/main/install.sh | sh
```
</article>

<article className="col col--6">
Next, configure a `dbosctl` profile and log in.
`dbosctl login` prints a URL and a code for you to approve in your browser.
</article>

<article className="col col--6">
```bash
dbosctl config set dbos --managed
dbosctl login
```
</article>

<article className="col col--6">
Then, register your application with Conductor and create an API key.
The name you register must match your app's name in its DBOS configuration.
The key's secret is printed once and cannot be retrieved afterwards, so copy it now.
</article>

<article className="col col--6">
```bash
dbosctl app register dbos-starter-java
dbosctl api-key create dbos-starter-java-key
```
</article>

<article className="col col--6">
The starter app already depends on `dev.dbos:transact-enterprise`, the DBOS Enterprise Extensions package, which provides the connection to Conductor along with the advanced features.
</article>

<article className="col col--6">
</article>

<article className="col col--6">
Finally, provide your API key to your app through the `DBOS_CONDUCTOR_KEY` environment variable, then restart it to connect it to Conductor.
</article>

<article className="col col--6">
```bash
export DBOS_CONDUCTOR_KEY=<your-api-key>
./gradlew run
```
</article>

<article className="col col--6">
Your app is now connected to Conductor!
You can view and manage its workflows from the [DBOS Console](https://console.dbos.dev).
</article>

<article className="col col--6">
<img src={require('@site/static/img/workflow-management/workflow-steps.png').default} alt="Conductor Workflow Steps" width="800" className="custom-img"/>
</article>

<article className="col col--6">
Next:

- Check out the [**DBOS programming guide**](./java/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./java/integrating-dbos.md) to make it reliable with just a few lines of code.
</article>

</section>
</LargeTabItem>
<LargeTabItem value="rust" label="Rust">

:::caution Pre-production release
DBOS Transact for Rust 0.6 is a pre-production release, and isn't yet supported for production use.
Its API may still change in breaking ways between releases.
:::

:::tip
To teach your AI coding assistant to build with DBOS, try out [skills](./rust/prompting.md).
:::

#### 1. Download an Application

<section className="row list">
<article className="col col--6">

Download an example application and enter its directory.
DBOS requires Rust 1.97 or later.
</article>

<article className="col col--6">

```shell
git clone https://github.com/dbos-inc/dbos-demo-apps.git
cd dbos-demo-apps/rust/dbos-starter
```
</article>
</section>

#### 2. Launch Postgres

<section className="row list">
<article className="col col--6">

DBOS requires a Postgres database.
If you already have Postgres, you can set the `DBOS_SYSTEM_DATABASE_URL` environment variable to your connection string.
Otherwise, you can start Postgres in a Docker container and set environment variables with these commands:
</article>

<article className="col col--6">

```shell
docker run -d --name dbos-postgres -e POSTGRES_PASSWORD=dbos -p 5432:5432 postgres:17
export PGUSER=postgres
export PGPASSWORD=dbos
```
</article>
</section>

#### 3. Start Your App

<section className="row list">

<article className="col col--6">
Now, start your app!
</article>

<article className="col col--6">
```bash
cargo run
```
</article>

<article className="col col--6">
To see that your app is working, visit this URL in your browser: http://localhost:8080/

This app lets you test the reliability of DBOS for yourself.
Launch a durable workflow and watch it execute its three steps.
At any point, crash the app.
Then, restart it with `cargo run` and watch it seamlessly recover from where it left off.

Congratulations, you've run your first durable workflow with DBOS!
</article>

<article className="col col--6">
Next:

- Check out the [**DBOS programming guide**](./rust/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./rust/integrating-dbos.md) to make it reliable with just a few lines of code.
</article>

</section>

</LargeTabItem>

</LargeTabs>
