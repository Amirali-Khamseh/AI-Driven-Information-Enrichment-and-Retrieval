import { NextRequest, NextResponse } from "next/server";
import { extractBearerToken, isValidAdminToken } from "@/lib/adminAuth";
import { getSearchKeywordMetrics } from "@/lib/searchTelemetry";
import { ensureDatabaseInitialized } from "@/lib/db-init";

function getSearchConfig() {
  const endpoint = process.env.AZURE_SEARCH_ENDPOINT;
  const adminKey = process.env.AZURE_SEARCH_ADMIN_KEY;
  const indexName = process.env.AZURE_SEARCH_INDEX_NAME;

  if (!endpoint) throw new Error("AZURE_SEARCH_ENDPOINT is not set");
  if (!adminKey) throw new Error("AZURE_SEARCH_ADMIN_KEY is not set");
  if (!indexName) throw new Error("AZURE_SEARCH_INDEX_NAME is not set");

  return { endpoint: endpoint.replace(/\/$/, ""), adminKey, indexName };
}

type IndexStatsResponse = {
  documentCount?: number;
  storageSize?: number;
};

type Counter = {
  name?: string;
  usage?: number;
  quota?: number;
};

type ServiceStatsResponse = {
  counters?: unknown;
};

function normalizeCounters(counters: unknown): Counter[] {
  if (!counters) return [];

  if (Array.isArray(counters)) {
    return counters as Counter[];
  }

  if (typeof counters === "object") {
    const maybeValue = (counters as { value?: unknown }).value;
    if (Array.isArray(maybeValue)) {
      return maybeValue as Counter[];
    }

    return Object.entries(counters as Record<string, unknown>).reduce<
      Counter[]
    >((acc, [name, value]) => {
      if (typeof value === "object" && value !== null) {
        const entry = value as { usage?: number; quota?: number };
        acc.push({
          name,
          usage: entry.usage,
          quota: entry.quota,
        });
      }
      return acc;
    }, []);
  }

  return [];
}

function findCounter(counters: Counter[], name: string): Counter | null {
  const normalize = (value: string) =>
    value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const target = normalize(name);
  return (
    counters.find((c) => (c.name ? normalize(c.name) === target : false)) ??
    counters.find((c) =>
      c.name ? normalize(c.name).includes(target) : false,
    ) ??
    null
  );
}

export async function GET(req: NextRequest) {
  try {
    // Ensure database is initialized
    await ensureDatabaseInitialized();

    const token = extractBearerToken(req.headers.get("authorization"));
    if (!isValidAdminToken(token)) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 },
      );
    }

    const { endpoint, adminKey, indexName } = getSearchConfig();
    const apiVersion = "2024-07-01";
    const headers = {
      "api-key": adminKey,
      Accept: "application/json",
    };

    const [indexStatsRes, serviceStatsRes] = await Promise.all([
      fetch(
        `${endpoint}/indexes/${encodeURIComponent(indexName)}/stats?api-version=${apiVersion}`,
        { headers },
      ),
      fetch(`${endpoint}/servicestats?api-version=${apiVersion}`, { headers }),
    ]);

    if (!indexStatsRes.ok) {
      const details = await indexStatsRes.text();
      return NextResponse.json(
        {
          success: false,
          message: `Failed to fetch index stats: ${indexStatsRes.status}`,
          details,
        },
        { status: 502 },
      );
    }

    const indexStats = (await indexStatsRes.json()) as IndexStatsResponse;
    const serviceStats = serviceStatsRes.ok
      ? ((await serviceStatsRes.json()) as ServiceStatsResponse)
      : null;
    const counters = normalizeCounters(serviceStats?.counters);
    const serviceStatsNote = serviceStatsRes.ok
      ? counters.length === 0
        ? "Service counters are not exposed for this service/region/SKU."
        : null
      : `Service stats endpoint unavailable (${serviceStatsRes.status}).`;

    const documentCounter = findCounter(counters, "Document Count");
    const storageCounter = findCounter(counters, "Storage Size");
    const keywordMetrics = await getSearchKeywordMetrics(8);

    return NextResponse.json(
      {
        success: true,
        service: {
          endpoint,
          indexName,
        },
        metrics: {
          indexDocumentCount: indexStats.documentCount ?? 0,
          indexStorageSizeBytes: indexStats.storageSize ?? 0,
          serviceDocumentUsage: documentCounter?.usage ?? null,
          serviceDocumentQuota: documentCounter?.quota ?? null,
          serviceStorageUsageBytes: storageCounter?.usage ?? null,
          serviceStorageQuotaBytes: storageCounter?.quota ?? null,
          serviceStatsNote,
          keywordMetrics,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch search metrics";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
