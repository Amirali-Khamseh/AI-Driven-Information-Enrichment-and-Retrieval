import bcryptjs from "bcryptjs";
import jwt from "jsonwebtoken";

const SALT_ROUNDS = 10;
const JWT_SECRET =
  process.env.JWT_SECRET || "your-secret-key-change-in-production";
const JWT_EXPIRY = "7d";

export interface JWTPayload {
  username: string;
  iat?: number;
  exp?: number;
}

/**
 * Hash a password using bcrypt
 */
export async function hashPassword(password: string): Promise<string> {
  try {
    const hash = await bcryptjs.hash(password, SALT_ROUNDS);
    return hash;
  } catch (error) {
    console.error("Error hashing password:", error);
    throw new Error("Failed to hash password");
  }
}

/**
 * Verify a password against its hash
 */
export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  try {
    const match = await bcryptjs.compare(password, hash);
    return match;
  } catch (error) {
    console.error("Error verifying password:", error);
    return false;
  }
}

/**
 * Generate a JWT token
 */
export function generateJWT(username: string): string {
  try {
    const token = jwt.sign({ username }, JWT_SECRET, {
      expiresIn: JWT_EXPIRY,
      algorithm: "HS256",
    });
    return token;
  } catch (error) {
    console.error("Error generating JWT:", error);
    throw new Error("Failed to generate JWT token");
  }
}

/**
 * Verify and decode a JWT token
 */
export function verifyJWT(token: string): JWTPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      algorithms: ["HS256"],
    });

    if (
      typeof decoded === "object" &&
      decoded !== null &&
      "username" in decoded
    ) {
      return decoded as JWTPayload;
    }

    return null;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      console.warn("JWT token has expired");
    } else if (error instanceof jwt.JsonWebTokenError) {
      console.warn("Invalid JWT token:", (error as Error).message);
    }
    return null;
  }
}

/**
 * Extract JWT token from Authorization header (Bearer token)
 */
export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;

  const parts = authHeader.split(" ");
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") {
    return null;
  }

  return parts[1];
}

/**
 * Extract and verify JWT token from Authorization header
 */
export function extractAndVerifyJWT(
  authHeader: string | null,
): JWTPayload | null {
  const token = extractBearerToken(authHeader);
  if (!token) return null;

  return verifyJWT(token);
}
