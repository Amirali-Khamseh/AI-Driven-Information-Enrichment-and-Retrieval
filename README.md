# Thesis project

## AI-based information enrichment, retrieval, and accessible presentation workflow.

# Azure resource creation [win]

0- Azure CLI installed
1- `aZ login` / `az login --use-device-code`
2- cd [PROJECT_DIR]
3- Run

```
powershell -ExecutionPolicy Bypass -File .\scripts\provision-azure.ps1
```

Destroy all provisioned Azure resources:

```
powershell -ExecutionPolicy Bypass -File .\scripts\destroy-azure.ps1
```

purge before re-run

```
az cognitiveservices account purge `
  --name "thesis-hybrid-search-foundry" `
  --resource-group "thesis-hybrid-search-rg" `
  --location "germanywestcentral"

```

#Fix version for embedding in Azure foundary
$OPENAI_API_VERSION = "2024-10-21"

## Running the app

```
docker compose up
```

## call the seed end point to get the predefined data

```
POST localhost:3000/api/seed
```
