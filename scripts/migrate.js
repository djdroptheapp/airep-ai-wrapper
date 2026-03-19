#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "pg";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");
const migrationsDir = path.join(repoRoot, "packages", "db", "migrations");
const migrationTable = "schema_migrations";

function getDatabaseUrl() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required");
  }

  return databaseUrl;
}

function checksum(content) {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

async function loadMigrations(dir = migrationsDir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right));

  const migrations = [];
  for (const fileName of files) {
    const filePath = path.join(dir, fileName);
    const sql = await fs.readFile(filePath, "utf8");
    migrations.push({
      fileName,
      filePath,
      sql,
      checksum: checksum(sql)
    });
  }

  return migrations;
}

async function ensureMigrationTable(client) {
  await client.query(`
    create table if not exists ${migrationTable} (
      file_name text primary key,
      checksum text not null,
      applied_at timestamptz not null default now()
    )
  `);
}

async function loadAppliedMigrations(client) {
  const result = await client.query(
    `select file_name, checksum from ${migrationTable} order by applied_at asc, file_name asc`
  );

  return new Map(
    result.rows.map((row) => [
      row.file_name,
      {
        checksum: row.checksum
      }
    ])
  );
}

async function applyMigration(client, migration) {
  await client.query("begin");
  try {
    await client.query(migration.sql);
    await client.query(
      `insert into ${migrationTable} (file_name, checksum) values ($1, $2)`,
      [migration.fileName, migration.checksum]
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

export async function runMigrations() {
  const client = new Client({
    connectionString: getDatabaseUrl()
  });

  await client.connect();
  try {
    await ensureMigrationTable(client);
    const appliedMigrations = await loadAppliedMigrations(client);
    const migrations = await loadMigrations();

    let appliedCount = 0;
    for (const migration of migrations) {
      const applied = appliedMigrations.get(migration.fileName);
      if (applied) {
        if (applied.checksum !== migration.checksum) {
          throw new Error(
            `Migration ${migration.fileName} was already applied but its contents changed. Add a new migration instead of editing an existing one.`
          );
        }

        continue;
      }

      console.log(`Applying ${migration.fileName}`);
      await applyMigration(client, migration);
      appliedCount += 1;
    }

    if (appliedCount === 0) {
      console.log("No pending migrations.");
    } else {
      console.log(`Applied ${appliedCount} migration(s).`);
    }
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runMigrations().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
