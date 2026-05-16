# TU chemnitz final master thesis project

### AI-Driven Information Enrichment and Retrieval Workflow

## Azure resource creation (Windows PowerShell required!⚠️)

1. Install Azure CLI: [Azure CLI docs](https://learn.microsoft.com/en-us/cli/azure/?view=azure-cli-latest)
2. Sign in: `az login` (or `az login --use-device-code`).
3. From the project root, run:

```
powershell -ExecutionPolicy Bypass -File .\scripts\provision-azure.ps1
```

When provisioning completes, you should see:

```
========================================
  ALL RESOURCES CREATED SUCCESSFULLY!
========================================
```

## Environment variables

1. Copy `env-example` to `.env` at the project root.
2. The Azure credentials are written into `env-example` by the provisioning script. If they are missing, check the terminal output from provisioning and copy them to the `.env`.
3. Set `GEMINI_API_KEY` with your own key. You can create one at https://aistudio.google.com/api-keys.

⚠️Note: Free keys can be limited and may not support integration tests.

## Running the app

```
docker compose up
```

The app is available at http://localhost:3000.

If port 3000 is busy, check the replacment opened port in the terminal you have run docker.
Once the App is running succesfully, you need to run the first set of ingestion data via seed data⬇️.

## Seed data

Call this after the app is running and Azure services are configured:

```
POST http://localhost:3000/api/seed
```

Expected response (200):

```
{
  "success": true,
  "message": "Seeded N documents",
  "documents": [
    { "id": "...", "title": "...", "blobUrl": "..." }
  ]
}
```

Idempotency: this endpoint is not idempotent. Each call generates new document IDs, uploads new blobs, and re-indexes them.

## Scripts

```
npm run test
```

Run all Vitest tests in watch mode.

```
npm run test:unit
```

Run only unit tests (exclude integration tests).

```
npm run test:integration
```

Run the ingest route integration tests.

```
npm run test-coverage-ingest-route
```

Run ingest integration tests with coverage for `src/services/consolidationService.ts`.

```
npm run lint:a11y
```

Run focused accessibility linting on selected UI pages and components.

## Admin panel credentials

Default credentials (from `env-example`):

- Username: `admin`
- Password: `TUchemnitz`

If you change `ADMIN_USERNAME` or `ADMIN_PASSWORD` in `.env`, re-seed the admin user before logging in.

## Azure cleanup ⚠️

To avoid ongoing costs, delete provisioned resources when finished:

```
powershell -ExecutionPolicy Bypass -File .\scripts\destroy-azure.ps1
```
