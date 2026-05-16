import { execute, query } from "./postgres";
import { hashPassword } from "./auth";

/**
 * Initialize and create all required database tables
 * Run this on application startup
 */
export async function initializeDatabase(): Promise<void> {
  try {
    // Create page_visitor_metrics table
    await execute(`
      CREATE TABLE IF NOT EXISTS page_visitor_metrics (
        id SERIAL PRIMARY KEY,
        page_path TEXT NOT NULL,
        visit_date DATE NOT NULL,
        page_views INTEGER NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(page_path, visit_date)
      );
    `);

    // Create index on page_path for faster queries
    await execute(`
      CREATE INDEX IF NOT EXISTS idx_page_visitor_metrics_page_path
      ON page_visitor_metrics(page_path);
    `);

    // Create index on visit_date for date range queries
    await execute(`
      CREATE INDEX IF NOT EXISTS idx_page_visitor_metrics_visit_date
      ON page_visitor_metrics(visit_date);
    `);

    // Create search_keyword_metrics table
    await execute(`
      CREATE TABLE IF NOT EXISTS search_keyword_metrics (
        id SERIAL PRIMARY KEY,
        keyword TEXT NOT NULL UNIQUE,
        count BIGINT NOT NULL DEFAULT 1,
        last_searched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create index on count for top keywords queries
    await execute(`
      CREATE INDEX IF NOT EXISTS idx_search_keyword_metrics_count
      ON search_keyword_metrics(count DESC);
    `);

    // Create admin_users table
    await execute(`
      CREATE TABLE IF NOT EXISTS admin_users (
        id SERIAL PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log("✓ Database tables initialized successfully");
  } catch (error) {
    console.error("✗ Failed to initialize database tables:", error);
    throw error;
  }
}

/**
 * Seed initial admin user if it doesn't exist
 */
export async function seedAdminUser(
  username: string,
  password: string,
): Promise<void> {
  try {
    // Check if admin user already exists
    const existingUser = await query(
      "SELECT id FROM admin_users WHERE username = $1",
      [username],
    );

    if (existingUser.length > 0) {
      console.log(`✓ Admin user '${username}' already exists`);
      return;
    }

    // Hash the password and insert admin user
    const passwordHash = await hashPassword(password);

    await execute(
      "INSERT INTO admin_users (username, password_hash) VALUES ($1, $2)",
      [username, passwordHash],
    );

    console.log(`✓ Admin user '${username}' created successfully`);
  } catch (error) {
    console.error("✗ Failed to seed admin user:", error);
    throw error;
  }
}

/**
 * Initialize database on application startup
 * This should be called once during app initialization
 */
let initialized = false;

export async function ensureDatabaseInitialized(): Promise<void> {
  if (initialized) return;

  try {
    await initializeDatabase();

    // Seed admin user from environment variables
    const adminUsername = process.env.ADMIN_USERNAME || "admin";
    const adminPassword = process.env.ADMIN_PASSWORD || "TUchemnitz";

    await seedAdminUser(adminUsername, adminPassword);

    initialized = true;
  } catch (error) {
    console.error("✗ Database initialization failed:", error);
    throw error;
  }
}
