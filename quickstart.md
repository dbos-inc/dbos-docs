# Get Started with DBOS

> DBOS is a library for building reliable programs.
> This guide shows you how to install and run it on your computer.

<LargeTabItem value="python" label="Python">

:::tip
Connect your AI agent to DBOS [skills](./python/prompting.md) and [MCP server](./integrations/mcp.md).
:::

<section className="row list">
<article className="col col--6">

#### 1. Create a Virtual Environment
Create and activate a Python virtual environment in a directory.
DBOS requires Python 3.10 or later.

</article>

<article className="col col--6">

**macOS or Linux**

```shell
python3 -m venv dbos-app-starter/.venv
cd dbos-app-starter
source .venv/bin/activate
```

**Windows (PowerShell)**

```shell
python3 -m venv dbos-app-starter/.venv
cd dbos-app-starter
.venv\Scripts\activate.ps1
```

**Windows (cmd)**

```shell
python3 -m venv dbos-app-starter/.venv
cd dbos-app-starter
.venv\Scripts\activate.bat
```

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

</article>

<article className="col col--6">
</article>

</section>

#### 4. Connect to DBOS Conductor and Enterprise Extensions

<section className="row list">

<article className="col col--6">
You can connect your app to [DBOS Conductor](./conductor/overview.md) hosted by DBOS, or self-host Conductor on your own infrastructure.

First, install [`dbosctl`](./conductor/reference/dbosctl.md), the Conductor command-line client.
On Windows, [download a release binary](https://github.com/dbos-inc/dbos-ctl/releases) instead.
</article>

<article className="col col--6">
```bash
curl -sSfL https://raw.githubusercontent.com/dbos-inc/dbos-ctl/main/install.sh | sh
```
</article>

</section>

**DBOS-hosted**

<section className="row list">

<article className="col col--6">
Sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then configure a `dbosctl` profile and log in.
`dbosctl login` prints a URL and a code for you to approve in your browser.
</article>

<article className="col col--6">
```bash
dbosctl config set dbos --managed
dbosctl config use dbos
dbosctl login
```
</article>

<article className="col col--6">
Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.
</article>

<article className="col col--6">
```bash
dbosctl app register dbos-app-starter
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-app-starter-key)
```
</article>

<article className="col col--6">
Next, install the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `dbos-enterprise`, which DBOS requires to connect to Conductor.
</article>

<article className="col col--6">
```bash
pip install "dbos[enterprise]"
```
</article>

<article className="col col--6">
Finally, restart your app from this terminal to connect it to Conductor.
</article>

<article className="col col--6">
```bash
python3 main.py
```
</article>

<article className="col col--6">
Your app is now connected to Conductor!
You can view and manage its workflows from the [DBOS Console](https://console.dbos.dev).
</article>

<article className="col col--6">

</article>

</section>

**Self-hosted**

<section className="row list">

<article className="col col--6">
Self-hosted Conductor needs a license key.
To get a trial key, sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then log in with `dbosctl` and create the key.
`dbosctl login` prints a URL and a code for you to approve in your browser.
</article>

<article className="col col--6">
```bash
dbosctl config set dbos --managed
dbosctl login --profile dbos
export DBOS_CONDUCTOR_LICENSE_KEY=$(dbosctl license-key create --profile dbos)
```
</article>

<article className="col col--6">
Next, start Conductor and the DBOS Console with Docker.
This downloads a Docker Compose file that runs Conductor, the Console, and a Postgres database for Conductor's own data, and waits until they are ready.
</article>

<article className="col col--6">
```bash
curl -sSfLO https://docs.dbos.dev/conductor/docker-compose.yml
docker compose up -d --wait
```
</article>

<article className="col col--6">
Then, point `dbosctl` at your Conductor.
</article>

<article className="col col--6">
```bash
dbosctl config set local --url http://localhost:8090
dbosctl config use local
```
</article>

<article className="col col--6">
Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.
</article>

<article className="col col--6">
```bash
dbosctl app register dbos-app-starter
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-app-starter-key)
```
</article>

<article className="col col--6">
Next, install the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `dbos-enterprise`, which DBOS requires to connect to Conductor.
</article>

<article className="col col--6">
```bash
pip install "dbos[enterprise]"
```
</article>

<article className="col col--6">
Then, point your app at your Conductor: add a `conductor_url` setting to its DBOS configuration in `main.py`.
</article>

<article className="col col--6">
```python title="main.py"
config: DBOSConfig = {
    "name": "dbos-app-starter",
    "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
    "application_version": "0.1.0",
    "conductor_key": os.environ.get("DBOS_CONDUCTOR_KEY"),
    # highlight-next-line
    "conductor_url": "ws://localhost:8090/",
}
```
</article>

<article className="col col--6">
Finally, restart your app from this terminal, so it picks up the key you exported.
</article>

<article className="col col--6">
```bash
python3 main.py
```
</article>

<article className="col col--6">
Your app is now connected to your self-hosted Conductor!
You can view and manage its workflows from your DBOS Console at http://localhost.

This setup is for development and trials.
To run Conductor in production, see the [self-hosting guide](./conductor/self-hosting/hosting-conductor.md).
</article>

<article className="col col--6">

</article>

</section>

<section className="row list">

<article className="col col--6">
Next:

- Check out the [**DBOS programming guide**](./python/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./python/integrating-dbos.md) to make it reliable with just a few lines of code.
- Explore [**DBOS Enterprise Extensions**](./enterprise-extensions.md) for advanced durable execution features.
- Explore [**DBOS Conductor**](./conductor/overview.md) for distributed workflow recovery, observability, and management.
</article>

</section>

</LargeTabItem>

<LargeTabItem value="typescript" label="TypeScript">

:::tip
Connect your AI agent to DBOS [skills](./typescript/prompting.md) and [MCP server](./integrations/mcp.md).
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

</article>

</section>

#### 4. Connect to DBOS Conductor and Enterprise Extensions

<section className="row list">

<article className="col col--6">
You can connect your app to [DBOS Conductor](./conductor/overview.md) hosted by DBOS, or self-host Conductor on your own infrastructure.

First, install [`dbosctl`](./conductor/reference/dbosctl.md), the Conductor command-line client.
On Windows, [download a release binary](https://github.com/dbos-inc/dbos-ctl/releases) instead.
</article>

<article className="col col--6">
```bash
curl -sSfL https://raw.githubusercontent.com/dbos-inc/dbos-ctl/main/install.sh | sh
```
</article>

</section>

**DBOS-hosted**

<section className="row list">

<article className="col col--6">
Sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then configure a `dbosctl` profile and log in.
`dbosctl login` prints a URL and a code for you to approve in your browser.
</article>

<article className="col col--6">
```bash
dbosctl config set dbos --managed
dbosctl config use dbos
dbosctl login
```
</article>

<article className="col col--6">
Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.
</article>

<article className="col col--6">
```bash
dbosctl app register dbos-node-starter
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-node-starter-key)
```
</article>

<article className="col col--6">
Next, install the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `@dbos-inc/dbos-enterprise`, which DBOS requires to connect to Conductor.
</article>

<article className="col col--6">
```bash
npm install @dbos-inc/dbos-enterprise
```
</article>

<article className="col col--6">
Finally, restart your app from this terminal to connect it to Conductor.
</article>

<article className="col col--6">
```bash
npm run start
```
</article>

<article className="col col--6">
Your app is now connected to Conductor!
You can view and manage its workflows from the [DBOS Console](https://console.dbos.dev).
</article>

<article className="col col--6">

</article>

</section>

**Self-hosted**

<section className="row list">

<article className="col col--6">
Self-hosted Conductor needs a license key.
To get a trial key, sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then log in with `dbosctl` and create the key.
`dbosctl login` prints a URL and a code for you to approve in your browser.
</article>

<article className="col col--6">
```bash
dbosctl config set dbos --managed
dbosctl login --profile dbos
export DBOS_CONDUCTOR_LICENSE_KEY=$(dbosctl license-key create --profile dbos)
```
</article>

<article className="col col--6">
Next, start Conductor and the DBOS Console with Docker.
This downloads a Docker Compose file that runs Conductor, the Console, and a Postgres database for Conductor's own data, and waits until they are ready.
</article>

<article className="col col--6">
```bash
curl -sSfLO https://docs.dbos.dev/conductor/docker-compose.yml
docker compose up -d --wait
```
</article>

<article className="col col--6">
Then, point `dbosctl` at your Conductor.
</article>

<article className="col col--6">
```bash
dbosctl config set local --url http://localhost:8090
dbosctl config use local
```
</article>

<article className="col col--6">
Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.
</article>

<article className="col col--6">
```bash
dbosctl app register dbos-node-starter
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-node-starter-key)
```
</article>

<article className="col col--6">
Next, install the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `@dbos-inc/dbos-enterprise`, which DBOS requires to connect to Conductor.
</article>

<article className="col col--6">
```bash
npm install @dbos-inc/dbos-enterprise
```
</article>

<article className="col col--6">
Then, point your app at your Conductor: add a `conductorURL` option to its `DBOS.launch` call in `src/main.ts`.
</article>

<article className="col col--6">
```typescript title="src/main.ts"
await DBOS.launch({
  conductorKey: process.env.DBOS_CONDUCTOR_KEY,
  // highlight-next-line
  conductorURL: "ws://localhost:8090/",
});
```
</article>

<article className="col col--6">
Finally, restart your app from this terminal, so it picks up the key you exported.
</article>

<article className="col col--6">
```bash
npm run build
npm run start
```
</article>

<article className="col col--6">
Your app is now connected to your self-hosted Conductor!
You can view and manage its workflows from your DBOS Console at http://localhost.

This setup is for development and trials.
To run Conductor in production, see the [self-hosting guide](./conductor/self-hosting/hosting-conductor.md).
</article>

<article className="col col--6">

</article>

</section>

<section className="row list">

<article className="col col--6">
Next:

- Check out the [**DBOS programming guide**](./typescript/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./typescript/integrating-dbos.md) to make it reliable with just a few lines of code.
- Explore [**DBOS Enterprise Extensions**](./enterprise-extensions.md) for advanced durable execution features.
- Explore [**DBOS Conductor**](./conductor/overview.md) for distributed workflow recovery, observability, and management.
</article>

</section>

</LargeTabItem>

<LargeTabItem value="golang" label="Go">

:::tip
Connect your AI agent to DBOS [skills](./golang/prompting.md) and [MCP server](./integrations/mcp.md).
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

</article>
</section>

#### 4. Connect to DBOS Conductor and Enterprise Extensions

<section className="row list">

<article className="col col--6">
You can connect your app to [DBOS Conductor](./conductor/overview.md) hosted by DBOS, or self-host Conductor on your own infrastructure.

First, install [`dbosctl`](./conductor/reference/dbosctl.md), the Conductor command-line client.
On Windows, [download a release binary](https://github.com/dbos-inc/dbos-ctl/releases) instead.
</article>

<article className="col col--6">
```bash
curl -sSfL https://raw.githubusercontent.com/dbos-inc/dbos-ctl/main/install.sh | sh
```
</article>

</section>

**DBOS-hosted**

<section className="row list">

<article className="col col--6">
Sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then configure a `dbosctl` profile and log in.
`dbosctl login` prints a URL and a code for you to approve in your browser.
</article>

<article className="col col--6">
```bash
dbosctl config set dbos --managed
dbosctl config use dbos
dbosctl login
```
</article>

<article className="col col--6">
Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.
</article>

<article className="col col--6">
```bash
dbosctl app register dbos-go-starter
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-go-starter-key)
```
</article>

<article className="col col--6">
The starter app already imports the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `go.dbos.dev/dbos-enterprise-go`, which DBOS requires to connect to Conductor.
</article>

<article className="col col--6">
</article>

<article className="col col--6">
Finally, restart your app from this terminal to connect it to Conductor.
</article>

<article className="col col--6">
```bash
go run main.go
```
</article>

<article className="col col--6">
Your app is now connected to Conductor!
You can view and manage its workflows from the [DBOS Console](https://console.dbos.dev).
</article>

<article className="col col--6">

</article>

</section>

**Self-hosted**

<section className="row list">

<article className="col col--6">
Self-hosted Conductor needs a license key.
To get a trial key, sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then log in with `dbosctl` and create the key.
`dbosctl login` prints a URL and a code for you to approve in your browser.
</article>

<article className="col col--6">
```bash
dbosctl config set dbos --managed
dbosctl login --profile dbos
export DBOS_CONDUCTOR_LICENSE_KEY=$(dbosctl license-key create --profile dbos)
```
</article>

<article className="col col--6">
Next, start Conductor and the DBOS Console with Docker.
This downloads a Docker Compose file that runs Conductor, the Console, and a Postgres database for Conductor's own data, and waits until they are ready.
</article>

<article className="col col--6">
```bash
curl -sSfLO https://docs.dbos.dev/conductor/docker-compose.yml
docker compose up -d --wait
```
</article>

<article className="col col--6">
Then, point `dbosctl` at your Conductor.
</article>

<article className="col col--6">
```bash
dbosctl config set local --url http://localhost:8090
dbosctl config use local
```
</article>

<article className="col col--6">
Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.
</article>

<article className="col col--6">
```bash
dbosctl app register dbos-go-starter
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-go-starter-key)
```
</article>

<article className="col col--6">
The starter app already imports the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `go.dbos.dev/dbos-enterprise-go`, which DBOS requires to connect to Conductor.
</article>

<article className="col col--6">
</article>

<article className="col col--6">
Then, point your app at your Conductor: add a `ConductorURL` field to its DBOS configuration in `main.go`.
</article>

<article className="col col--6">
```go title="main.go"
dbosCtx, err = dbos.NewContext(context.Background(), dbos.Config{
    DatabaseURL:        os.Getenv("DBOS_SYSTEM_DATABASE_URL"),
    AppName:            "dbos-go-starter",
    ApplicationVersion: "0.1.0",
    ConductorAPIKey:    os.Getenv("DBOS_CONDUCTOR_KEY"),
    // highlight-next-line
    ConductorURL:       "ws://localhost:8090/",
})
```
</article>

<article className="col col--6">
Finally, restart your app from this terminal, so it picks up the key you exported.
</article>

<article className="col col--6">
```bash
go run main.go
```
</article>

<article className="col col--6">
Your app is now connected to your self-hosted Conductor!
You can view and manage its workflows from your DBOS Console at http://localhost.

This setup is for development and trials.
To run Conductor in production, see the [self-hosting guide](./conductor/self-hosting/hosting-conductor.md).
</article>

<article className="col col--6">

</article>

</section>

<section className="row list">

<article className="col col--6">
Next:

- Check out the [**DBOS programming guide**](./golang/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./golang/integrating-dbos.md) to make it reliable with just a few lines of code.
- Explore [**DBOS Enterprise Extensions**](./enterprise-extensions.md) for advanced durable execution features.
- Explore [**DBOS Conductor**](./conductor/overview.md) for distributed workflow recovery, observability, and management.
</article>

</section>

</LargeTabItem>

<LargeTabItem value="java" label="Java">

:::tip
Connect your AI agent to DBOS [skills](./java/prompting.md) and [MCP server](./integrations/mcp.md).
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

</article>

<article className="col col--6">
</article>

</section>

#### 4. Connect to DBOS Conductor and Enterprise Extensions

<section className="row list">

<article className="col col--6">
You can connect your app to [DBOS Conductor](./conductor/overview.md) hosted by DBOS, or self-host Conductor on your own infrastructure.

First, install [`dbosctl`](./conductor/reference/dbosctl.md), the Conductor command-line client.
On Windows, [download a release binary](https://github.com/dbos-inc/dbos-ctl/releases) instead.
</article>

<article className="col col--6">
```bash
curl -sSfL https://raw.githubusercontent.com/dbos-inc/dbos-ctl/main/install.sh | sh
```
</article>

</section>

**DBOS-hosted**

<section className="row list">

<article className="col col--6">
Sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then configure a `dbosctl` profile and log in.
`dbosctl login` prints a URL and a code for you to approve in your browser.
</article>

<article className="col col--6">
```bash
dbosctl config set dbos --managed
dbosctl config use dbos
dbosctl login
```
</article>

<article className="col col--6">
Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.
</article>

<article className="col col--6">
```bash
dbosctl app register dbos-starter-java
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-starter-java-key)
```
</article>

<article className="col col--6">
The starter app already depends on the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `dev.dbos:transact-enterprise`, which DBOS requires to connect to Conductor.
</article>

<article className="col col--6">
</article>

<article className="col col--6">
Finally, restart your app from this terminal to connect it to Conductor.
</article>

<article className="col col--6">
```bash
./gradlew run
```
</article>

<article className="col col--6">
Your app is now connected to Conductor!
You can view and manage its workflows from the [DBOS Console](https://console.dbos.dev).
</article>

<article className="col col--6">

</article>

</section>

**Self-hosted**

<section className="row list">

<article className="col col--6">
Self-hosted Conductor needs a license key.
To get a trial key, sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then log in with `dbosctl` and create the key.
`dbosctl login` prints a URL and a code for you to approve in your browser.
</article>

<article className="col col--6">
```bash
dbosctl config set dbos --managed
dbosctl login --profile dbos
export DBOS_CONDUCTOR_LICENSE_KEY=$(dbosctl license-key create --profile dbos)
```
</article>

<article className="col col--6">
Next, start Conductor and the DBOS Console with Docker.
This downloads a Docker Compose file that runs Conductor, the Console, and a Postgres database for Conductor's own data, and waits until they are ready.
</article>

<article className="col col--6">
```bash
curl -sSfLO https://docs.dbos.dev/conductor/docker-compose.yml
docker compose up -d --wait
```
</article>

<article className="col col--6">
Then, point `dbosctl` at your Conductor.
</article>

<article className="col col--6">
```bash
dbosctl config set local --url http://localhost:8090
dbosctl config use local
```
</article>

<article className="col col--6">
Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.
</article>

<article className="col col--6">
```bash
dbosctl app register dbos-starter-java
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-starter-java-key)
```
</article>

<article className="col col--6">
The starter app already depends on the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `dev.dbos:transact-enterprise`, which DBOS requires to connect to Conductor.
</article>

<article className="col col--6">
</article>

<article className="col col--6">
Then, point your app at your Conductor: add `withConductorDomain` to its DBOS configuration in `app/src/main/java/org/example/App.java`.
</article>

<article className="col col--6">
```java title="app/src/main/java/org/example/App.java"
DBOSConfig.defaults("dbos-starter-java")
    .withDatabaseUrl(dbUrl)
    .withDbUser(dbUser)
    .withDbPassword(dbPassword)
    .withConductorKey(System.getenv("DBOS_CONDUCTOR_KEY"))
    // highlight-next-line
    .withConductorDomain("ws://localhost:8090/")
    .withAppVersion("0.2.0");
```
</article>

<article className="col col--6">
Finally, restart your app from this terminal, so it picks up the key you exported.
</article>

<article className="col col--6">
```bash
./gradlew run
```
</article>

<article className="col col--6">
Your app is now connected to your self-hosted Conductor!
You can view and manage its workflows from your DBOS Console at http://localhost.

This setup is for development and trials.
To run Conductor in production, see the [self-hosting guide](./conductor/self-hosting/hosting-conductor.md).
</article>

<article className="col col--6">

</article>

</section>

<section className="row list">

<article className="col col--6">
Next:

- Check out the [**DBOS programming guide**](./java/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./java/integrating-dbos.md) to make it reliable with just a few lines of code.
- Explore [**DBOS Enterprise Extensions**](./enterprise-extensions.md) for advanced durable execution features.
- Explore [**DBOS Conductor**](./conductor/overview.md) for distributed workflow recovery, observability, and management.
</article>

</section>
</LargeTabItem>
<LargeTabItem value="rust" label="Rust">

:::caution Pre-production release
DBOS Transact for Rust 0.6 is a pre-production release, and isn't yet supported for production use.
Its API may still change in breaking ways between releases.
:::

:::tip
Connect your AI agent to DBOS [skills](./rust/prompting.md).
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
