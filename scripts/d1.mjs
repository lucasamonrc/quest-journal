// Applies migrations to a remote D1 database by name: `node scripts/d1.mjs migrate <name>`.
// `cf d1 migrations apply` takes an ID, and no IDs are checked in (cloudflare.config.ts binds
// databases by name), so this looks the ID up first and creates the database if it's missing.
import { execFileSync } from "node:child_process";

const [command, name] = process.argv.slice(2);
if (command !== "migrate" || !name) {
  console.error("usage: node scripts/d1.mjs migrate <database-name>");
  process.exit(2);
}

const cf = (...args) =>
  execFileSync("pnpm", ["exec", "cf", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });

/** The UUID of the database called exactly `name` (`--name` also matches by prefix). */
function find() {
  const found = JSON.parse(cf("d1", "list", "--name", name));
  return found.find((db) => db.name === name)?.uuid;
}

let id = find();
if (!id) {
  console.info(`creating D1 database ${name}`);
  cf("d1", "create", "--name", name);
  id = find();
  if (!id) throw new Error(`created ${name} but can't find it`);
}

execFileSync("pnpm", ["exec", "cf", "d1", "migrations", "apply", id], { stdio: "inherit" });
