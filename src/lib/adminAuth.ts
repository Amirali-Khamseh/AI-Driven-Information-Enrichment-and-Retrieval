function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (normalized.length % 4)) % 4);
  return atob(`${normalized}${padding}`);
}

export function isValidAdminToken(token: string | null | undefined): boolean {
  if (!token) return false;

  // On the client side, we can only do basic validation
  // Real validation happens on the server side
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;

    // Decode JWT payload (handle URL-safe base64)
    let payload;
    try {
      payload = JSON.parse(decodeBase64Url(parts[1]));
    } catch {
      console.error("Failed to decode JWT payload");
      return false;
    }

    // Just check if a username field exists
    if (!payload.username) return false;

    // Check if token is expired (exp is in seconds)
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      console.warn("Token has expired");
      return false;
    }

    return true;
  } catch (error) {
    console.error("Token validation error:", error);
    return false;
  }
}

// Re-export for backward compatibility with existing code
export function extractBearerToken(
  authorizationHeader: string | null,
): string | null {
  if (!authorizationHeader) return null;

  const parts = authorizationHeader.split(" ");
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") {
    return null;
  }

  return parts[1];
}
