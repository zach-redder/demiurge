// Runs a private Postgres for this project from the installed PostgreSQL programs.
// It has its own folder and port, so other databases on the computer are never touched.
//   node scripts/local-db.mjs start | stop | status
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import pg from "pg";

const PORT = 5440, USER = "demiurge", DATABASES = ["demiurge", "demiurge_test", "demiurge_e2e"];
const root = resolve(import.meta.dirname, ".."), local = join(root, ".local"), data = join(local, "pg");
const exe = process.platform === "win32" ? ".exe" : "";

function binDir() {
  const installs = "C:/Program Files/PostgreSQL";
  const found = [
    process.env.PG_BIN,
    ...(existsSync(installs) ? readdirSync(installs).sort((a, b) => Number(b) - Number(a)).map((v) => join(installs, v, "bin")) : []),
    ...(process.env.PATH ?? "").split(process.platform === "win32" ? ";" : ":"),
  ].find((d) => d && existsSync(join(d, `initdb${exe}`)));
  if (!found) throw new Error("PostgreSQL isn't installed. Install it, or set PG_BIN to the folder that holds initdb.");
  return found;
}
const run = (name, args) => spawnSync(join(binDir(), name + exe), args, { stdio: "ignore", windowsHide: true }).status;
const running = () => existsSync(data) && run("pg_ctl", ["status", "-D", data]) === 0;

async function start() {
  mkdirSync(local, { recursive: true });
  if (!existsSync(join(data, "PG_VERSION"))) {
    // Only this computer can connect, and it only ever holds sample data.
    if (run("initdb", ["-D", data, "-U", USER, "-E", "UTF8", "--locale=C", "--auth=trust"]) !== 0) throw new Error("Couldn't create the local database.");
  }
  if (!running()) {
    const options = `-p ${PORT} -c listen_addresses=127.0.0.1 -c timezone=UTC`;
    if (run("pg_ctl", ["start", "-w", "-D", data, "-l", join(local, "pg.log"), "-o", options]) !== 0) throw new Error("Postgres didn't start. See .local/pg.log.");
  }
  const client = new pg.Client({ connectionString: `postgres://${USER}@127.0.0.1:${PORT}/postgres` });
  await client.connect();
  const { rows } = await client.query("select datname from pg_database");
  for (const name of DATABASES) if (!rows.some((r) => r.datname === name)) await client.query(`create database ${name}`);
  await client.end();

  const env = join(root, ".env.local");
  if (!existsSync(env)) {
    writeFileSync(env, [
      `DATABASE_URL=postgres://${USER}@127.0.0.1:${PORT}/demiurge`,
      "BETTER_AUTH_URL=http://localhost:4400",
      `BETTER_AUTH_SECRET=${randomBytes(32).toString("base64")}`,
      "OWNER_EMAIL=owner@example.com",
      "",
    ].join("\n"));
    console.log("Wrote .env.local with local settings.");
  }
  console.log(`Local database is running on port ${PORT}.`);
}

const command = process.argv[2] ?? "start";
if (command === "start") await start();
else if (command === "stop") { if (running()) run("pg_ctl", ["stop", "-w", "-D", data, "-m", "fast"]); console.log("Local database is stopped."); }
else console.log(running() ? "running" : "stopped");
