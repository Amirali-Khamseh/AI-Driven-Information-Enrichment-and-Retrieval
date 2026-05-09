"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ADMIN_TOKEN_STORAGE_KEY } from "@/app/const";
import { validateAndFormat, type PayloadType } from "@/utils/payloadFormatter";
import { isValidAdminToken } from "@/lib/adminAuth";
import { VisitorBarChart } from "@/components/visitor-bar-chart";

interface SearchMetrics {
  indexDocumentCount: number;
  indexStorageSizeBytes: number;
  serviceStorageUsageBytes: number | null;
  serviceStorageQuotaBytes: number | null;
  serviceStatsNote?: string | null;
  keywordMetrics?: {
    totalSearches: number;
    uniqueKeywords: number;
    topKeywords: Array<{
      keyword: string;
      count: number;
      lastSearchedAt: string;
    }>;
  };
}

interface VisitorMetricsData {
  date: string;
  homePage: number;
  courseDiscovery: number;
  courseDetails: number;
}

function formatBytes(value: number | null): string {
  if (value == null) return "N/A";
  if (value === 0) return "0 B";

  const units = ["B", "KB", "MB", "GB", "TB"];
  const order = Math.min(
    Math.floor(Math.log(value) / Math.log(1024)),
    units.length - 1,
  );
  const scaled = value / 1024 ** order;
  return `${scaled.toFixed(order === 0 ? 0 : 2)} ${units[order]}`;
}

export default function AdminPanelPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const [payloadType, setPayloadType] = useState<PayloadType>("json");
  const [payload, setPayload] = useState("");
  const [validationMessage, setValidationMessage] = useState("");
  const [validationOk, setValidationOk] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [ingestResponse, setIngestResponse] = useState("");
  const [metrics, setMetrics] = useState<SearchMetrics | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(false);
  const [metricsError, setMetricsError] = useState("");
  const [visitorMetrics, setVisitorMetrics] = useState<VisitorMetricsData[]>(
    [],
  );
  const [visitorMetricsLoading, setVisitorMetricsLoading] = useState(false);
  const [visitorMetricsError, setVisitorMetricsError] = useState("");
  const [selectedPage, setSelectedPage] = useState<
    "homePage" | "courseDiscovery" | "courseDetails" | null
  >(null);

  const contentType = useMemo(
    () => (payloadType === "json" ? "application/json" : "application/xml"),
    [payloadType],
  );

  useEffect(() => {
    const stored = localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
    setIsAuthenticated(isValidAdminToken(stored));
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError("");
    setLoginLoading(true);

    if (!email || !password) {
      setLoginError("Username and password are required.");
      setLoginLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: email,
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setLoginError(data.message || "Login failed. Please try again.");
        setLoginLoading(false);
        return;
      }

      localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, data.token);
      if (!isValidAdminToken(data.token)) {
        localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
        setLoginError("Received an invalid session token. Please try again.");
        setLoginLoading(false);
        return;
      }

      setIsAuthenticated(true);
      setEmail("");
      setPassword("");
      setLoginLoading(false);

      // Force a route transition so the authenticated panel state is shown reliably.
      window.location.assign("/admin-panel");
    } catch (error) {
      setLoginError(
        error instanceof Error
          ? `Login error: ${error.message}`
          : "Login error. Please try again.",
      );
      setLoginLoading(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    setIsAuthenticated(false);
    setEmail("");
    setPassword("");
    setLoginError("");
    setMetrics(null);
    setMetricsError("");
  }

  async function fetchSearchMetrics() {
    const token = localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
    if (!isValidAdminToken(token)) {
      setMetricsError("Session expired. Please log in again.");
      setIsAuthenticated(false);
      return;
    }

    setMetricsLoading(true);
    setMetricsError("");

    try {
      const res = await fetch("/api/admin/search-metrics", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      if (!res.ok || !data?.success) {
        setMetricsError(
          data?.message || `Failed to load metrics (${res.status}).`,
        );
        return;
      }

      setMetrics(data.metrics as SearchMetrics);
    } catch (error) {
      setMetricsError(
        error instanceof Error
          ? `Failed to load metrics: ${error.message}`
          : "Failed to load metrics.",
      );
    } finally {
      setMetricsLoading(false);
    }
  }

  useEffect(() => {
    if (!isAuthenticated) return;
    void fetchSearchMetrics();
  }, [isAuthenticated]);

  async function fetchVisitorMetrics() {
    const token = localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
    if (!isValidAdminToken(token)) {
      setVisitorMetricsError("Session expired. Please log in again.");
      setIsAuthenticated(false);
      return;
    }

    setVisitorMetricsLoading(true);
    setVisitorMetricsError("");

    try {
      const res = await fetch("/api/admin/visitor-metrics?days=30", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      if (!res.ok || !data?.success) {
        setVisitorMetricsError(
          data?.message || `Failed to load visitor metrics (${res.status}).`,
        );
        return;
      }

      setVisitorMetrics(data.data as VisitorMetricsData[]);
    } catch (error) {
      setVisitorMetricsError(
        error instanceof Error
          ? `Failed to load visitor metrics: ${error.message}`
          : "Failed to load visitor metrics.",
      );
    } finally {
      setVisitorMetricsLoading(false);
    }
  }

  useEffect(() => {
    if (!isAuthenticated) return;
    void fetchVisitorMetrics();
  }, [isAuthenticated]);

  function handleValidateAndFormat() {
    const result = validateAndFormat(payload, payloadType);

    if (!result.valid) {
      setValidationOk(false);
      setValidationMessage(result.error || "Invalid payload.");
      return;
    }

    setValidationOk(true);
    setValidationMessage("Syntax is valid.");
    if (result.formatted) {
      setPayload(result.formatted);
    }
  }

  async function handleUpload() {
    setIngestResponse("");

    const result = validateAndFormat(payload, payloadType);
    if (!result.valid) {
      setValidationOk(false);
      setValidationMessage(result.error || "Invalid payload.");
      return;
    }

    const token = localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
    if (!isValidAdminToken(token)) {
      setValidationOk(false);
      setValidationMessage("Session expired. Please log in again.");
      setIsAuthenticated(false);
      return;
    }

    setSubmitting(true);
    try {
      const body = result.formatted || payload;
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: {
          "Content-Type": contentType,
          Authorization: `Bearer ${token}`,
        },
        body,
      });

      const text = await res.text();
      try {
        const parsed = JSON.parse(text);
        setIngestResponse(JSON.stringify(parsed, null, 2));
      } catch {
        setIngestResponse(text || `Request finished with status ${res.status}`);
      }

      if (!res.ok) {
        setValidationOk(false);
        setValidationMessage(`Upload failed with status ${res.status}.`);
      } else {
        setValidationOk(true);
        setValidationMessage("Upload successful.");
      }
    } catch (error) {
      setValidationOk(false);
      setValidationMessage(
        error instanceof Error
          ? `Upload failed: ${error.message}`
          : "Upload failed.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!isAuthenticated) {
    return (
      <main className="min-h-screen bg-background text-foreground px-6 py-16">
        <section className="mx-auto max-w-md rounded-xl border bg-card p-6 shadow-sm">
          <h1 className="text-2xl font-semibold mb-2">Admin Panel Login</h1>
          <p className="text-sm text-muted-foreground mb-6">
            Enter your admin credentials to access ingestion tools.
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="email">
                Email
              </label>
              <Input
                id="email"
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@across.edu"
                autoComplete="username"
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="password">
                Password
              </label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>

            {loginError && (
              <p className="text-sm text-destructive" role="alert">
                {loginError}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={loginLoading}>
              {loginLoading ? "Logging in..." : "Login"}
            </Button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background text-foreground px-6 py-10">
      <section className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Admin Panel</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Validate JSON/XML and upload data to the ingest API.
            </p>
          </div>
          <Button variant="outline" onClick={handleLogout}>
            Logout
          </Button>
        </div>

        <div className="rounded-xl border bg-card p-4 sm:p-6 space-y-4">
          <div className="rounded-lg border bg-muted/20 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">Azure AI Search Metrics</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchSearchMetrics}
                disabled={metricsLoading}
              >
                {metricsLoading ? "Refreshing..." : "Refresh"}
              </Button>
            </div>

            {metricsError && (
              <p className="text-sm text-destructive" role="status">
                {metricsError}
              </p>
            )}

            {metrics?.serviceStatsNote && (
              <p className="text-xs text-muted-foreground" role="status">
                Note: {metrics.serviceStatsNote}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-md border bg-background p-3">
                <p className="text-xs text-muted-foreground">Index Documents</p>
                <p className="text-lg font-semibold">
                  {metrics ? metrics.indexDocumentCount.toLocaleString() : "-"}
                </p>
              </div>

              <div className="rounded-md border bg-background p-3">
                <p className="text-xs text-muted-foreground">Index Storage</p>
                <p className="text-lg font-semibold">
                  {metrics ? formatBytes(metrics.indexStorageSizeBytes) : "-"}
                </p>
              </div>

              <div className="rounded-md border bg-background p-3">
                <p className="text-xs text-muted-foreground">
                  Avg Document Size
                </p>
                <p className="text-lg font-semibold">
                  {metrics && metrics.indexDocumentCount > 0
                    ? formatBytes(
                        Math.round(
                          metrics.indexStorageSizeBytes /
                            metrics.indexDocumentCount,
                        ),
                      )
                    : "N/A"}
                </p>
              </div>

              <div className="rounded-md border bg-background p-3">
                <p className="text-xs text-muted-foreground">
                  Service Storage Usage
                </p>
                <p className="text-lg font-semibold">
                  {metrics
                    ? `${formatBytes(metrics.serviceStorageUsageBytes)} / ${formatBytes(metrics.serviceStorageQuotaBytes)}`
                    : "N/A"}
                </p>
              </div>
            </div>

            <div className="rounded-md border bg-background p-3 space-y-3">
              <p className="text-sm font-semibold">Keyword Search Metrics</p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-md border bg-muted/20 p-3">
                  <p className="text-xs text-muted-foreground">
                    Total Searches
                  </p>
                  <p className="text-lg font-semibold">
                    {metrics?.keywordMetrics
                      ? metrics.keywordMetrics.totalSearches.toLocaleString()
                      : "0"}
                  </p>
                </div>
                <div className="rounded-md border bg-muted/20 p-3">
                  <p className="text-xs text-muted-foreground">
                    Unique Keywords
                  </p>
                  <p className="text-lg font-semibold">
                    {metrics?.keywordMetrics
                      ? metrics.keywordMetrics.uniqueKeywords.toLocaleString()
                      : "0"}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs text-muted-foreground mb-2">
                  Top Keywords
                </p>
                {metrics?.keywordMetrics?.topKeywords?.length ? (
                  <div className="space-y-2">
                    {metrics.keywordMetrics.topKeywords.map((item) => (
                      <div
                        key={item.keyword}
                        className="flex items-center justify-between rounded-md border bg-muted/10 px-3 py-2"
                      >
                        <p className="text-sm font-medium">{item.keyword}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.count} searches
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No keyword searches recorded yet.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-lg border bg-muted/20 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">Visitor Analytics</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchVisitorMetrics}
                disabled={visitorMetricsLoading}
              >
                {visitorMetricsLoading ? "Refreshing..." : "Refresh"}
              </Button>
            </div>

            {visitorMetricsError && (
              <p className="text-sm text-destructive" role="status">
                {visitorMetricsError}
              </p>
            )}

            {visitorMetrics.length > 0 && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={selectedPage === null ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedPage(null)}
                  >
                    All Pages
                  </Button>
                  <Button
                    variant={
                      selectedPage === "homePage" ? "default" : "outline"
                    }
                    size="sm"
                    onClick={() => setSelectedPage("homePage")}
                  >
                    Home Page
                  </Button>
                  <Button
                    variant={
                      selectedPage === "courseDiscovery" ? "default" : "outline"
                    }
                    size="sm"
                    onClick={() => setSelectedPage("courseDiscovery")}
                  >
                    Course Discovery
                  </Button>
                  <Button
                    variant={
                      selectedPage === "courseDetails" ? "default" : "outline"
                    }
                    size="sm"
                    onClick={() => setSelectedPage("courseDetails")}
                  >
                    Course Details
                  </Button>
                </div>

                <div className="rounded-md border bg-background p-4 w-full">
                  <VisitorBarChart
                    data={visitorMetrics}
                    height={350}
                    selectedPage={selectedPage ?? undefined}
                  />
                </div>
              </div>
            )}

            {visitorMetrics.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No visitor data recorded yet. Visit the site to start tracking.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={payloadType === "json" ? "default" : "outline"}
              onClick={() => setPayloadType("json")}
            >
              JSON
            </Button>
            <Button
              type="button"
              variant={payloadType === "xml" ? "default" : "outline"}
              onClick={() => setPayloadType("xml")}
            >
              XML
            </Button>
            <span className="text-xs text-muted-foreground">
              Content-Type: {contentType}
            </span>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="payload">
              Payload
            </label>
            <textarea
              id="payload"
              value={payload}
              onChange={(e) => setPayload(e.target.value)}
              placeholder={
                payloadType === "json"
                  ? '{\n  "title": "Example"\n}'
                  : "<subject><title>Example</title></subject>"
              }
              className="min-h-70 w-full rounded-md border bg-background px-3 py-2 text-sm font-mono outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={handleValidateAndFormat}
            >
              Validate and Format
            </Button>
            <Button type="button" onClick={handleUpload} disabled={submitting}>
              {submitting ? "Uploading..." : "Upload to Ingest"}
            </Button>
          </div>

          {validationMessage && (
            <p
              className={`text-sm ${
                validationOk ? "text-primary" : "text-destructive"
              }`}
              role="status"
            >
              {validationMessage}
            </p>
          )}

          <div className="space-y-2">
            <p className="text-sm font-medium">Ingest Response</p>
            <pre className="max-h-75 overflow-auto rounded-md border bg-muted/30 p-3 text-xs whitespace-pre-wrap wrap-break-word">
              {ingestResponse || "No response yet."}
            </pre>
          </div>
        </div>
      </section>
    </main>
  );
}
