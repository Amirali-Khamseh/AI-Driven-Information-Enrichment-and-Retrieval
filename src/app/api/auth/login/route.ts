import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/postgres";
import {
  verifyPassword,
  generateJWT,
} from "@/lib/auth";
import { ensureDatabaseInitialized } from "@/lib/db-init";

export const runtime = "nodejs";

interface LoginRequest {
  username: string;
  password: string;
}

interface AdminUser {
  id: number;
  username: string;
  password_hash: string;
}

export async function POST(req: NextRequest) {
  try {
    // Ensure database is initialized
    await ensureDatabaseInitialized();

    // Parse request body
    let body: LoginRequest;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid request body" },
        { status: 400 },
      );
    }

    const { username, password } = body;

    // Validate input
    if (!username || !password) {
      return NextResponse.json(
        { success: false, message: "Username and password are required" },
        { status: 400 },
      );
    }

    // Query admin user from database
    const users = await query<AdminUser>(
      "SELECT id, username, password_hash FROM admin_users WHERE username = $1",
      [username],
    );

    if (users.length === 0) {
      return NextResponse.json(
        { success: false, message: "Invalid credentials" },
        { status: 401 },
      );
    }

    const user = users[0];

    // Verify password
    const passwordMatch = await verifyPassword(password, user.password_hash);

    if (!passwordMatch) {
      return NextResponse.json(
        { success: false, message: "Invalid credentials" },
        { status: 401 },
      );
    }

    // Generate JWT token
    const token = generateJWT(user.username);

    return NextResponse.json(
      {
        success: true,
        message: "Login successful",
        token,
        user: {
          id: user.id,
          username: user.username,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Error during login:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 },
    );
  }
}
