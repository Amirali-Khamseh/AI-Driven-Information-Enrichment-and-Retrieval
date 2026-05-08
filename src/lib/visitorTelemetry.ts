import { query, execute } from "@/lib/postgres";

interface VisitorMetricsRow {
  page_path: string;
  visit_date: string;
  page_views: number;
}

interface VisitorMetricsResponse {
  date: string;
  homePage: number;
  courseDiscovery: number;
  courseDetails: number;
}

function normalizePagePath(pagePath: string): string {
  // Normalize page paths to group by type
  // /course-discovery/[id] -> course-details
  // / -> home
  // /course-discovery -> course-discovery
  if (
    pagePath.startsWith("/course-discovery/") &&
    pagePath !== "/course-discovery"
  ) {
    return "course-details";
  }
  return pagePath;
}

function getTodayDate(): string {
  const today = new Date();
  return today.toISOString().split("T")[0]; // YYYY-MM-DD format
}

export async function recordPageVisit(pagePath: string): Promise<void> {
  const normalizedPath = normalizePagePath(pagePath);
  if (!normalizedPath) return;

  const visitDate = getTodayDate();

  await execute(
    `
    INSERT INTO page_visitor_metrics (page_path, visit_date, page_views)
    VALUES ($1, $2::DATE, 1)
    ON CONFLICT(page_path, visit_date)
    DO UPDATE SET page_views = page_visitor_metrics.page_views + 1;
  `,
    [normalizedPath, visitDate],
  );
}

export async function getVisitorMetrics(
  days: number = 30,
): Promise<VisitorMetricsResponse[]> {
  // Calculate start date (N days ago)
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  const startDateStr = startDate.toISOString().split("T")[0];

  // Get all metrics for the date range
  const results = await query<VisitorMetricsRow>(
    `
    SELECT page_path, visit_date::TEXT, page_views
    FROM page_visitor_metrics
    WHERE visit_date >= $1::DATE
    ORDER BY visit_date ASC, page_path ASC;
  `,
    [startDateStr],
  );

  // Parse results and aggregate by date
  const metricsMap = new Map<string, VisitorMetricsResponse>();

  results.forEach((row) => {
    const {
      page_path: pagePath,
      visit_date: visitDate,
      page_views: pageViews,
    } = row;

    if (!metricsMap.has(visitDate)) {
      metricsMap.set(visitDate, {
        date: visitDate,
        homePage: 0,
        courseDiscovery: 0,
        courseDetails: 0,
      });
    }

    const metrics = metricsMap.get(visitDate)!;
    if (pagePath === "/") {
      metrics.homePage += pageViews;
    } else if (pagePath === "/course-discovery") {
      metrics.courseDiscovery += pageViews;
    } else if (pagePath === "course-details") {
      metrics.courseDetails += pageViews;
    }
  });

  // Convert map to sorted array
  return Array.from(metricsMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}
