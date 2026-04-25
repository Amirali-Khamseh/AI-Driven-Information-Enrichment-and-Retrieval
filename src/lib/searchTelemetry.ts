import { query, execute } from "@/lib/postgres";

interface TotalsRow {
  total_searches: number;
  unique_keywords: number;
}

interface TopKeywordRow {
  keyword: string;
  count: number;
  last_searched_at: string;
}

function normalizeQuery(queryText: string): string {
  return queryText.trim().toLowerCase().replace(/\s+/g, " ");
}

export async function recordSearchQuery(queryText: string): Promise<void> {
  const normalized = normalizeQuery(queryText);
  if (!normalized) return;

  await execute(
    `
    INSERT INTO search_keyword_metrics (keyword, count, last_searched_at)
    VALUES ($1, 1, CURRENT_TIMESTAMP)
    ON CONFLICT(keyword)
    DO UPDATE SET
      count = search_keyword_metrics.count + 1,
      last_searched_at = CURRENT_TIMESTAMP;
  `,
    [normalized],
  );
}

export async function getSearchKeywordMetrics(limit: number = 8): Promise<{
  totalSearches: number;
  uniqueKeywords: number;
  topKeywords: Array<{
    keyword: string;
    count: number;
    lastSearchedAt: string;
  }>;
}> {
  const totalsResult = await query<TotalsRow>(
    `
    SELECT
      COALESCE(SUM(count), 0)::BIGINT AS total_searches,
      COUNT(*)::BIGINT AS unique_keywords
    FROM search_keyword_metrics;
  `,
  );

  const topResult = await query<TopKeywordRow>(
    `
    SELECT keyword, count, last_searched_at::TEXT
    FROM search_keyword_metrics
    ORDER BY count DESC, last_searched_at DESC
    LIMIT $1;
  `,
    [Math.max(1, Math.floor(limit))],
  );

  const totalsRow: TotalsRow = totalsResult[0] || {
    total_searches: 0,
    unique_keywords: 0,
  };

  return {
    totalSearches: Number(totalsRow.total_searches || 0),
    uniqueKeywords: Number(totalsRow.unique_keywords || 0),
    topKeywords: topResult.map((row: TopKeywordRow) => ({
      keyword: row.keyword,
      count: Number(row.count),
      lastSearchedAt: row.last_searched_at,
    })),
  };
}
