/**
 * Seed script to create admin user in the database
 * Run with: node scripts/seed-admin.js
 */

const bcryptjs = require("bcryptjs");
const { Pool } = require("pg");
require("dotenv").config();

const SALT_ROUNDS = 10;

async function seedAdmin() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    console.log("🔌 Connecting to database...");
    const client = await pool.connect();
    console.log("✓ Connected to database");

    // Get credentials from env
    const adminUsername = process.env.ADMIN_USERNAME || "admin";
    const adminPassword = process.env.ADMIN_PASSWORD || "TUchemnitz";

    // Check if user exists
    const result = await client.query(
      "SELECT id FROM admin_users WHERE username = $1",
      [adminUsername]
    );

    if (result.rows.length > 0) {
      console.log(`✓ Admin user '${adminUsername}' already exists`);
      client.release();
      await pool.end();
      process.exit(0);
    }

    // Hash password
    console.log("🔐 Hashing password...");
    const passwordHash = await bcryptjs.hash(adminPassword, SALT_ROUNDS);

    // Insert admin user
    console.log(`📝 Creating admin user '${adminUsername}'...`);
    await client.query(
      "INSERT INTO admin_users (username, password_hash) VALUES ($1, $2)",
      [adminUsername, passwordHash]
    );

    console.log(`✓ Admin user '${adminUsername}' created successfully!`);
    console.log(`\n📋 Login Credentials:`);
    console.log(`   Username: ${adminUsername}`);
    console.log(`   Password: ${adminPassword}`);

    client.release();
    await pool.end();
    process.exit(0);
  } catch (error) {
    console.error("✗ Error seeding admin user:", error.message);
    process.exit(1);
  }
}

seedAdmin();
