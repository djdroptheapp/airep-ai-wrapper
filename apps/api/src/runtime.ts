import { Pool, type PoolConfig } from "pg";
import { createPgRepositories, type DatabaseRepositories } from "@airep/db";
import { defaultModels } from "./config/models.js";
import {
  createEmptyInMemoryStore,
  createInMemoryRepositories
} from "./data/repositories.js";
import { adaptDatabaseRepositories } from "./data/postgres-adapter.js";
import { createProvider } from "./services/provider.js";
import type { AppDeps } from "./types.js";

export interface RuntimeDepsOptions {
  env: {
    DATABASE_URL?: string | null;
  };
  createPool?: (config: PoolConfig) => unknown;
  createPgRepositories?: (pool: unknown) => DatabaseRepositories;
}

export function createRuntimeDeps(options: RuntimeDepsOptions): AppDeps {
  const store = createEmptyInMemoryStore();

  if (options.env.DATABASE_URL) {
    const createPool = options.createPool ?? ((config: PoolConfig) => new Pool(config));
    const pgPool = createPool({
      connectionString: options.env.DATABASE_URL
    });
    const buildPgRepositories =
      options.createPgRepositories ??
      ((pool: unknown) => createPgRepositories(pool as Pool));

    return {
      mode: "postgres",
      store,
      repositories: adaptDatabaseRepositories(buildPgRepositories(pgPool)),
      now: () => new Date(),
      models: defaultModels,
      provider: createProvider()
    };
  }

  return {
    mode: "memory",
    store,
    repositories: createInMemoryRepositories(store),
    now: () => new Date(),
    models: defaultModels,
    provider: createProvider()
  };
}
