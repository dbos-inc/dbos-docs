# Get Started with DBOS

> Install DBOS and build your first durable application in Python, TypeScript, Go, Java, or Rust.

DBOS is a library for building reliable programs.
This guide shows you how to install and run it on your computer.

:::tip Using an AI coding agent?
Install DBOS Agent Skills for your coding agent: `npx skills add dbos-inc/agent-skills`.
See [Develop with AI](./develop-with-ai.md) for more.
:::

**Python**

#### 1. Create a Virtual Environment
Create and activate a Python virtual environment in a directory.
DBOS requires Python 3.10 or later.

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

#### 2. Install and Initialize DBOS
Install DBOS and FastAPI (used by the example application).
Then initialize an example application.

```shell
pip install dbos 'fastapi[standard]'
dbos init --template dbos-app-starter
```

#### 3. Start Your App

Now, start your app!

```bash
python3 main.py
```

To see that your app is working, visit this URL in your browser: http://localhost:8000/

This app lets you test the reliability of DBOS for yourself.
Launch a durable workflow and watch it execute its three steps.
At any point, crash the app.
Then, restart it with `python3 main.py` and watch it seamlessly recover from where it left off.

Congratulations, you've run your first durable workflow with DBOS!

#### 4. Connect to DBOS Conductor and Enterprise Extensions

You can connect your app to [DBOS Conductor](./conductor/overview.md) hosted by DBOS, or self-host Conductor on your own infrastructure.

First, install [`dbosctl`](./conductor/reference/dbosctl.md), the Conductor command-line client.
On Windows, [download a release binary](https://github.com/dbos-inc/dbos-ctl/releases) instead.

```bash
curl -sSfL https://raw.githubusercontent.com/dbos-inc/dbos-ctl/main/install.sh | sh
```

**DBOS-hosted**

Sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then configure a `dbosctl` profile and log in.
`dbosctl login` prints a URL and a code for you to approve in your browser.

```bash
dbosctl config set dbos --managed
dbosctl config use dbos
dbosctl login
```

Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.

```bash
dbosctl app register dbos-app-starter
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-app-starter-key)
```

Next, install the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `dbos-enterprise`, which DBOS requires to connect to Conductor.

```bash
pip install "dbos[enterprise]"
```

Finally, restart your app from this terminal to connect it to Conductor.

```bash
python3 main.py
```

Your app is now connected to Conductor!
You can view and manage its workflows from the [DBOS Console](https://console.dbos.dev).

**Self-hosted**

Self-hosted Conductor needs a license key.
To get a trial key, sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then log in with `dbosctl` and create the key.
`dbosctl login` prints a URL and a code for you to approve in your browser.

```bash
dbosctl config set dbos --managed
dbosctl login --profile dbos
export DBOS_CONDUCTOR_LICENSE_KEY=$(dbosctl license-key create --profile dbos)
```

Next, start Conductor and the DBOS Console with Docker.
This downloads a Docker Compose file that runs Conductor, the Console, and a Postgres database for Conductor's own data, and waits until they are ready.

```bash
curl -sSfLO https://docs.dbos.dev/conductor/docker-compose.yml
docker compose up -d --wait
```

Then, point `dbosctl` at your Conductor.

```bash
dbosctl config set local --url http://localhost:8090
dbosctl config use local
```

Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.

```bash
dbosctl app register dbos-app-starter
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-app-starter-key)
```

Next, install the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `dbos-enterprise`, which DBOS requires to connect to Conductor.

```bash
pip install "dbos[enterprise]"
```

Then, point your app at your Conductor: add a `conductor_url` setting to its DBOS configuration in `main.py`.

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

Finally, restart your app from this terminal, so it picks up the key you exported.

```bash
python3 main.py
```

Your app is now connected to your self-hosted Conductor!
You can view and manage its workflows from your DBOS Console at http://localhost.

This setup is for development and trials.
To run Conductor in production, see the [self-hosting guide](./conductor/self-hosting/hosting-conductor.md).

Next:

- Check out the [**DBOS programming guide**](./python/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./python/integrating-dbos.md) to make it reliable with just a few lines of code.
- Explore [**DBOS Enterprise Extensions**](./enterprise-extensions.md) for advanced durable execution features.
- Explore [**DBOS Conductor**](./conductor/overview.md) for distributed workflow recovery, observability, and management.

**TypeScript**

#### 1. Initialize an Application
Initialize a starter application and enter its directory.
DBOS requires Node v20 or later.

```shell
npx @dbos-inc/create@latest --template dbos-node-starter
cd dbos-node-starter
```

#### 2. Build Your Application
Install dependencies, then build your application.

```shell
npm install
npm run build
```

#### 3. Start Your App

DBOS requires a Postgres database.
If you already have Postgres, you can set the `DBOS_SYSTEM_DATABASE_URL` environment variable to your connection string.
Otherwise, you can start Postgres in a Docker container with this command:

```bash
npx dbos postgres start
```

Now, start your app!

```bash
npm run start
```

To see that your app is working, visit this URL in your browser: http://localhost:3000/

This app lets you test the reliability of DBOS for yourself.
Launch a durable workflow and watch it execute its three steps.
At any point, crash the app.
Then, restart it with `npm run start` and watch it seamlessly recover from where it left off.

Congratulations, you've run your first durable workflow with DBOS!

#### 4. Connect to DBOS Conductor and Enterprise Extensions

You can connect your app to [DBOS Conductor](./conductor/overview.md) hosted by DBOS, or self-host Conductor on your own infrastructure.

First, install [`dbosctl`](./conductor/reference/dbosctl.md), the Conductor command-line client.
On Windows, [download a release binary](https://github.com/dbos-inc/dbos-ctl/releases) instead.

```bash
curl -sSfL https://raw.githubusercontent.com/dbos-inc/dbos-ctl/main/install.sh | sh
```

**DBOS-hosted**

Sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then configure a `dbosctl` profile and log in.
`dbosctl login` prints a URL and a code for you to approve in your browser.

```bash
dbosctl config set dbos --managed
dbosctl config use dbos
dbosctl login
```

Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.

```bash
dbosctl app register dbos-node-starter
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-node-starter-key)
```

Next, install the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `@dbos-inc/dbos-enterprise`, which DBOS requires to connect to Conductor.

```bash
npm install @dbos-inc/dbos-enterprise
```

Finally, restart your app from this terminal to connect it to Conductor.

```bash
npm run start
```

Your app is now connected to Conductor!
You can view and manage its workflows from the [DBOS Console](https://console.dbos.dev).

**Self-hosted**

Self-hosted Conductor needs a license key.
To get a trial key, sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then log in with `dbosctl` and create the key.
`dbosctl login` prints a URL and a code for you to approve in your browser.

```bash
dbosctl config set dbos --managed
dbosctl login --profile dbos
export DBOS_CONDUCTOR_LICENSE_KEY=$(dbosctl license-key create --profile dbos)
```

Next, start Conductor and the DBOS Console with Docker.
This downloads a Docker Compose file that runs Conductor, the Console, and a Postgres database for Conductor's own data, and waits until they are ready.

```bash
curl -sSfLO https://docs.dbos.dev/conductor/docker-compose.yml
docker compose up -d --wait
```

Then, point `dbosctl` at your Conductor.

```bash
dbosctl config set local --url http://localhost:8090
dbosctl config use local
```

Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.

```bash
dbosctl app register dbos-node-starter
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-node-starter-key)
```

Next, install the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `@dbos-inc/dbos-enterprise`, which DBOS requires to connect to Conductor.

```bash
npm install @dbos-inc/dbos-enterprise
```

Then, point your app at your Conductor: add a `conductorURL` option to its `DBOS.launch` call in `src/main.ts`.

```typescript title="src/main.ts"
await DBOS.launch({
  conductorKey: process.env.DBOS_CONDUCTOR_KEY,
  // highlight-next-line
  conductorURL: "ws://localhost:8090/",
});
```

Finally, restart your app from this terminal, so it picks up the key you exported.

```bash
npm run build
npm run start
```

Your app is now connected to your self-hosted Conductor!
You can view and manage its workflows from your DBOS Console at http://localhost.

This setup is for development and trials.
To run Conductor in production, see the [self-hosting guide](./conductor/self-hosting/hosting-conductor.md).

Next:

- Check out the [**DBOS programming guide**](./typescript/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./typescript/integrating-dbos.md) to make it reliable with just a few lines of code.
- Explore [**DBOS Enterprise Extensions**](./enterprise-extensions.md) for advanced durable execution features.
- Explore [**DBOS Conductor**](./conductor/overview.md) for distributed workflow recovery, observability, and management.

**Go**

#### 1. Download an Application

Download an example application and enter its directory.
DBOS requires Go 1.26.0 or higher.

```shell
git clone https://github.com/dbos-inc/dbos-demo-apps.git
cd dbos-demo-apps/golang/dbos-go-starter
```

#### 2. Launch Postgres

DBOS requires a Postgres database.
If you already have Postgres, you can set the `DBOS_SYSTEM_DATABASE_URL` environment variable to your connection string.
Otherwise, you can install the DBOS Go CLI and use it to start Postgres in a Docker container:

```shell
go install github.com/dbos-inc/dbos-transact-golang/cmd/dbos@latest
dbos postgres start
export DBOS_SYSTEM_DATABASE_URL=postgres://postgres:dbos@localhost:5432/dbos_go_starter
```

#### 3. Start Your App

Now, download dependencies and start your app!

```bash
go mod tidy
go run main.go
```

To see that your app is working, visit this URL in your browser: http://localhost:8080/

This app lets you test the reliability of DBOS for yourself. Launch a durable workflow and watch it execute its three steps. At any point, crash the app. Then, restart it with `go run main.go` and watch it seamlessly recover from where it left off.

Congratulations, you've run your first durable workflow with DBOS!

#### 4. Connect to DBOS Conductor and Enterprise Extensions

You can connect your app to [DBOS Conductor](./conductor/overview.md) hosted by DBOS, or self-host Conductor on your own infrastructure.

First, install [`dbosctl`](./conductor/reference/dbosctl.md), the Conductor command-line client.
On Windows, [download a release binary](https://github.com/dbos-inc/dbos-ctl/releases) instead.

```bash
curl -sSfL https://raw.githubusercontent.com/dbos-inc/dbos-ctl/main/install.sh | sh
```

**DBOS-hosted**

Sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then configure a `dbosctl` profile and log in.
`dbosctl login` prints a URL and a code for you to approve in your browser.

```bash
dbosctl config set dbos --managed
dbosctl config use dbos
dbosctl login
```

Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.

```bash
dbosctl app register dbos-go-starter
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-go-starter-key)
```

The starter app already imports the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `go.dbos.dev/dbos-enterprise-go`, which DBOS requires to connect to Conductor.

Finally, restart your app from this terminal to connect it to Conductor.

```bash
go run main.go
```

Your app is now connected to Conductor!
You can view and manage its workflows from the [DBOS Console](https://console.dbos.dev).

**Self-hosted**

Self-hosted Conductor needs a license key.
To get a trial key, sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then log in with `dbosctl` and create the key.
`dbosctl login` prints a URL and a code for you to approve in your browser.

```bash
dbosctl config set dbos --managed
dbosctl login --profile dbos
export DBOS_CONDUCTOR_LICENSE_KEY=$(dbosctl license-key create --profile dbos)
```

Next, start Conductor and the DBOS Console with Docker.
This downloads a Docker Compose file that runs Conductor, the Console, and a Postgres database for Conductor's own data, and waits until they are ready.

```bash
curl -sSfLO https://docs.dbos.dev/conductor/docker-compose.yml
docker compose up -d --wait
```

Then, point `dbosctl` at your Conductor.

```bash
dbosctl config set local --url http://localhost:8090
dbosctl config use local
```

Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.

```bash
dbosctl app register dbos-go-starter
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-go-starter-key)
```

The starter app already imports the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `go.dbos.dev/dbos-enterprise-go`, which DBOS requires to connect to Conductor.

Then, point your app at your Conductor: add a `ConductorURL` field to its DBOS configuration in `main.go`.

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

Finally, restart your app from this terminal, so it picks up the key you exported.

```bash
go run main.go
```

Your app is now connected to your self-hosted Conductor!
You can view and manage its workflows from your DBOS Console at http://localhost.

This setup is for development and trials.
To run Conductor in production, see the [self-hosting guide](./conductor/self-hosting/hosting-conductor.md).

Next:

- Check out the [**DBOS programming guide**](./golang/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./golang/integrating-dbos.md) to make it reliable with just a few lines of code.
- Explore [**DBOS Enterprise Extensions**](./enterprise-extensions.md) for advanced durable execution features.
- Explore [**DBOS Conductor**](./conductor/overview.md) for distributed workflow recovery, observability, and management.

**Java**

#### 1. Download an Application

Download an example application and enter its directory.
DBOS requires Java 17 or higher.

```shell
git clone https://github.com/dbos-inc/dbos-demo-apps.git
cd dbos-demo-apps/java/dbos-starter
```

#### 2. Launch Postgres

DBOS requires a Postgres database.
If you already have Postgres, you can set the `DBOS_SYSTEM_JDBC_URL` environment variable to your connection string.
Otherwise, you can start Postgres in a Docker container and set environment variables with these commands:

```shell
docker run -d --name dbos-postgres -e POSTGRES_PASSWORD=dbos -p 5432:5432 postgres:17
export PGUSER=postgres
export PGPASSWORD=dbos
export DBOS_SYSTEM_JDBC_URL=jdbc:postgresql://localhost:5432/dbos_java_starter
```

#### 3. Start Your App

Now, start your app!

```bash
./gradlew run
```

To see that your app is working, visit this URL in your browser: http://localhost:7070/

This app lets you test the reliability of DBOS for yourself.
Launch a durable workflow and watch it execute its three steps.
At any point, crash the app.
Then, restart it with `./gradlew run` and watch it seamlessly recover from where it left off.

Congratulations, you've run your first durable workflow with DBOS!

#### 4. Connect to DBOS Conductor and Enterprise Extensions

You can connect your app to [DBOS Conductor](./conductor/overview.md) hosted by DBOS, or self-host Conductor on your own infrastructure.

First, install [`dbosctl`](./conductor/reference/dbosctl.md), the Conductor command-line client.
On Windows, [download a release binary](https://github.com/dbos-inc/dbos-ctl/releases) instead.

```bash
curl -sSfL https://raw.githubusercontent.com/dbos-inc/dbos-ctl/main/install.sh | sh
```

**DBOS-hosted**

Sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then configure a `dbosctl` profile and log in.
`dbosctl login` prints a URL and a code for you to approve in your browser.

```bash
dbosctl config set dbos --managed
dbosctl config use dbos
dbosctl login
```

Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.

```bash
dbosctl app register dbos-starter-java
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-starter-java-key)
```

The starter app already depends on the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `dev.dbos:transact-enterprise`, which DBOS requires to connect to Conductor.

Finally, restart your app from this terminal to connect it to Conductor.

```bash
./gradlew run
```

Your app is now connected to Conductor!
You can view and manage its workflows from the [DBOS Console](https://console.dbos.dev).

**Self-hosted**

Self-hosted Conductor needs a license key.
To get a trial key, sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect), then log in with `dbosctl` and create the key.
`dbosctl login` prints a URL and a code for you to approve in your browser.

```bash
dbosctl config set dbos --managed
dbosctl login --profile dbos
export DBOS_CONDUCTOR_LICENSE_KEY=$(dbosctl license-key create --profile dbos)
```

Next, start Conductor and the DBOS Console with Docker.
This downloads a Docker Compose file that runs Conductor, the Console, and a Postgres database for Conductor's own data, and waits until they are ready.

```bash
curl -sSfLO https://docs.dbos.dev/conductor/docker-compose.yml
docker compose up -d --wait
```

Then, point `dbosctl` at your Conductor.

```bash
dbosctl config set local --url http://localhost:8090
dbosctl config use local
```

Register your app with Conductor and create an API key for it.
The name you register must match your app's name in its DBOS configuration.
The key is shown only once, so this saves it in `DBOS_CONDUCTOR_KEY` for your app.

```bash
dbosctl app register dbos-starter-java
export DBOS_CONDUCTOR_KEY=$(dbosctl api-key create dbos-starter-java-key)
```

The starter app already depends on the [DBOS Enterprise Extensions](./enterprise-extensions.md) package, `dev.dbos:transact-enterprise`, which DBOS requires to connect to Conductor.

Then, point your app at your Conductor: add `withConductorDomain` to its DBOS configuration in `app/src/main/java/org/example/App.java`.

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

Finally, restart your app from this terminal, so it picks up the key you exported.

```bash
./gradlew run
```

Your app is now connected to your self-hosted Conductor!
You can view and manage its workflows from your DBOS Console at http://localhost.

This setup is for development and trials.
To run Conductor in production, see the [self-hosting guide](./conductor/self-hosting/hosting-conductor.md).

Next:

- Check out the [**DBOS programming guide**](./java/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./java/integrating-dbos.md) to make it reliable with just a few lines of code.
- Explore [**DBOS Enterprise Extensions**](./enterprise-extensions.md) for advanced durable execution features.
- Explore [**DBOS Conductor**](./conductor/overview.md) for distributed workflow recovery, observability, and management.

**Rust**

:::note
**DBOS Transact for Rust 0.7 is expected to be the final release before 1.0.**
We don't expect further breaking changes before 1.0, after which DBOS for Rust will follow a [standard SemVer deprecation policy](https://semver.org/#how-should-i-handle-deprecating-functionality).
:::

#### 1. Download an Application

Download an example application and enter its directory.
DBOS requires Rust 1.97 or later.

```shell
git clone https://github.com/dbos-inc/dbos-demo-apps.git
cd dbos-demo-apps/rust/dbos-starter
```

#### 2. Launch Postgres

DBOS requires a Postgres database.
If you already have Postgres, you can set the `DBOS_SYSTEM_DATABASE_URL` environment variable to your connection string.
Otherwise, you can start Postgres in a Docker container and set environment variables with these commands:

```shell
docker run -d --name dbos-postgres -e POSTGRES_PASSWORD=dbos -p 5432:5432 postgres:17
export PGUSER=postgres
export PGPASSWORD=dbos
```

#### 3. Start Your App

Now, start your app!

```bash
cargo run
```

To see that your app is working, visit this URL in your browser: http://localhost:8080/

This app lets you test the reliability of DBOS for yourself.
Launch a durable workflow and watch it execute its three steps.
At any point, crash the app.
Then, restart it with `cargo run` and watch it seamlessly recover from where it left off.

Congratulations, you've run your first durable workflow with DBOS!

Next:

- Check out the [**DBOS programming guide**](./rust/programming-guide.md) to learn how to build reliable applications with DBOS.
- Learn how to [**add DBOS to your application**](./rust/integrating-dbos.md) to make it reliable with just a few lines of code.
- Explore [**DBOS Enterprise Extensions**](./enterprise-extensions.md) for advanced durable execution features.
- Explore [**DBOS Conductor**](./conductor/overview.md) for distributed workflow recovery, observability, and management.

