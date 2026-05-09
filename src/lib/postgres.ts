import { Pool, PoolClient } from "pg";

type GlobalWithPg = typeof globalThis & {
  __pgPoolPromise?: Promise<Pool>;
};

function getDatabaseUrl(): string {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL environment variable is not set. Please configure it in your .env file.",
    );
  }

  return databaseUrl;
}

export async function getPgPool(): Promise<Pool> {
  const globalRef = globalThis as GlobalWithPg;

  if (globalRef.__pgPoolPromise) {
    return globalRef.__pgPoolPromise;
  }

  globalRef.__pgPoolPromise = (async () => {
    const pool = new Pool({
      connectionString: getDatabaseUrl(),
      max: 10, // connection pool size
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });

    // Handle pool errors
    pool.on("error", (err: Error) => {
      console.error("Unexpected error on idle client", err);
    });

    // Test the connection on startup
    try {
      const client = await pool.connect();
      console.log("✓ Connected to PostgreSQL database");
      client.release();
    } catch (error) {
      console.error("✗ Failed to connect to PostgreSQL:", error);
      throw error;
    }

    return pool;
  })();

  return globalRef.__pgPoolPromise;
}

export async function getPgClient(): Promise<PoolClient> {
  const pool = await getPgPool();
  return pool.connect();
}

export async function query<T = any>(
  sql: string,
  values?: any[],
): Promise<T[]> {
  const client = await getPgClient();
  try {
    const result = await client.query(sql, values);
    return result.rows as T[];
  } finally {
    client.release();
  }
}

export async function queryOne<T = any>(
  sql: string,
  values?: any[],
): Promise<T | null> {
  const rows = await query<T>(sql, values);
  return rows[0] ?? null;
}

export async function execute(sql: string, values?: any[]): Promise<void> {
  const client = await getPgClient();
  try {
    await client.query(sql, values);
  } finally {
    client.release();
  }
}

export async function executeReturning<T = any>(
  sql: string,
  values?: any[],
): Promise<T | null> {
  const client = await getPgClient();
  try {
    const result = await client.query(sql, values);
    return result.rows[0] ?? null;
  } finally {
    client.release();
  }
}
