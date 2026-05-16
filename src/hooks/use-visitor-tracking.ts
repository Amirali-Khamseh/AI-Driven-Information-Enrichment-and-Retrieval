"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function useVisitorTracking() {
  const pathname = usePathname();

  useEffect(() => {
    // Track page view on mount
    if (pathname) {
      // Send page view to tracking endpoint
      fetch("/api/visitors/track", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ pagePath: pathname }),
      }).catch((error) => {
        // Silently fail - don't break the page if tracking fails
        console.debug("Failed to track page view:", error);
      });
    }
  }, [pathname]);
}
