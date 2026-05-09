import fs from "fs";
import path from "path";
// @ts-ignore
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";

type GlobalWithSqlite = typeof globalThis & {
  __sqliteDbPromise?: Promise<Database>;
};

function resolveDbPath(): string {
  const configured = process.env.SQLITE_DB_PATH?.trim();
  if (configured) {
    return path.isAbsolute(configured)
      ? configured
      : path.join(process.cwd(), configured);
  }

  return path.join(process.cwd(), "data", "telemetry.sqlite");
}

function getSqlJsWasmPath(): string {
  return path.join(process.cwd(), "node_modules", "sql.js", "dist");
}

export function getSqliteDbPath(): string {
  return resolveDbPath();
}

export async function getSqliteDb(): Promise<Database> {
  const globalRef = globalThis as GlobalWithSqlite;
  if (globalRef.__sqliteDbPromise) return globalRef.__sqliteDbPromise;

  globalRef.__sqliteDbPromise = (async () => {
    const dbPath = resolveDbPath();
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });

    const SQL: SqlJsStatic = await initSqlJs({
      locateFile: (file: string) => path.join(getSqlJsWasmPath(), file),
    });

    if (fs.existsSync(dbPath)) {
      const fileBuffer = fs.readFileSync(dbPath);
      return new SQL.Database(fileBuffer);
    }

    return new SQL.Database();
  })();

  return globalRef.__sqliteDbPromise;
}

export async function persistSqliteDb(db: Database): Promise<void> {
  const dbPath = resolveDbPath();
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });

  const data = db.export();
  fs.writeFileSync(dbPath, Buffer.from(data));
}
