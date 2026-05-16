# ============================================================
# Microsoft AI Foundry Resource Provisioning Script
# Prerequisites: Azure CLI installed + logged in (run: az login)
# ============================================================

# ---------- CONFIGURE THESE ----------
$RESOURCE_GROUP   = "thesis-hybrid-search-rg"
$LOCATION         = "germanywestcentral"       
$STORAGE_ACCOUNT  = "thesishybsearchstorage"  
$SEARCH_SERVICE   = "thesis-hybrid-search-ai-search" 
$OPENAI_ACCOUNT   = "thesis-hybrid-search-foundry"    
$SPEECH_ACCOUNT   = "thesishybridsearchspeech"
$CONTAINER_NAME   = "thesis-hybrid-search-subjects"
$SEARCH_INDEX     = "thesis-hybrid-search-index"
$OPENAI_API_VERSION = "2024-10-21"
$CHAT_DEPLOYMENT_NAME = "gpt-4.1"
$CHAT_MODEL_NAME = "gpt-4.1"
$CHAT_MODEL_VERSION = "2025-04-14"
$SQLITE_DB_PATH = "./data/telemetry.sqlite"
# --------------------------------------

Write-Host "`n=== Step 1: Create Resource Group ===" -ForegroundColor Cyan
az group create --name $RESOURCE_GROUP --location $LOCATION

Write-Host "`n=== Step 2: Create Storage Account ===" -ForegroundColor Cyan
az storage account create `
  --name $STORAGE_ACCOUNT `
  --resource-group $RESOURCE_GROUP `
  --location $LOCATION `
  --sku Standard_LRS `
  --kind StorageV2

# Get connection string
$STORAGE_CONN_STR = az storage account show-connection-string `
  --name $STORAGE_ACCOUNT `
  --resource-group $RESOURCE_GROUP `
  --query connectionString -o tsv

# Create blob container
az storage container create `
  --name $CONTAINER_NAME `
  --connection-string $STORAGE_CONN_STR

Write-Host "`n=== Step 3: Create Azure AI Search ===" -ForegroundColor Cyan
az search service create `
  --name $SEARCH_SERVICE `
  --resource-group $RESOURCE_GROUP `
  --location $LOCATION `
  --sku basic `
  --partition-count 1 `
  --replica-count 1

# Get search admin key
$SEARCH_KEY = az search admin-key show `
  --service-name $SEARCH_SERVICE `
  --resource-group $RESOURCE_GROUP `
  --query primaryKey -o tsv

$SEARCH_ENDPOINT = "https://$SEARCH_SERVICE.search.windows.net"

Write-Host "`n=== Step 4: Create Microsoft AI Foundry ===" -ForegroundColor Cyan
az cognitiveservices account create `
  --name $OPENAI_ACCOUNT `
  --resource-group $RESOURCE_GROUP `
  --location $LOCATION `
  --kind AIServices `
  --sku S0 `
  --custom-domain $OPENAI_ACCOUNT

# Get Foundry key
$OPENAI_KEY = az cognitiveservices account keys list `
  --name $OPENAI_ACCOUNT `
  --resource-group $RESOURCE_GROUP `
  --query key1 -o tsv

$OPENAI_ENDPOINT = "https://$OPENAI_ACCOUNT.openai.azure.com"

Write-Host "`n=== Step 5: Create Azure AI Speech ===" -ForegroundColor Cyan
az cognitiveservices account create `
  --name $SPEECH_ACCOUNT `
  --resource-group $RESOURCE_GROUP `
  --location $LOCATION `
  --kind SpeechServices `
  --sku S0

# Get Speech key
$SPEECH_KEY = az cognitiveservices account keys list `
  --name $SPEECH_ACCOUNT `
  --resource-group $RESOURCE_GROUP `
  --query key1 -o tsv

$SPEECH_REGION = $LOCATION

Write-Host "`n=== Step 6: Configure Local SQLite Telemetry ===" -ForegroundColor Cyan
Write-Host "SQLite DB path: $SQLITE_DB_PATH" -ForegroundColor Yellow

Write-Host "`n=== Step 7: Deploy Foundry Models ===" -ForegroundColor Cyan

# Deploy embedding model
az cognitiveservices account deployment create `
  --name $OPENAI_ACCOUNT `
  --resource-group $RESOURCE_GROUP `
  --deployment-name "text-embedding-ada-002" `
  --model-name "text-embedding-ada-002" `
  --model-version "2" `
  --model-format OpenAI `
  --sku-capacity 120 `
  --sku-name GlobalStandard

# Deploy chat model
az cognitiveservices account deployment create `
  --name $OPENAI_ACCOUNT `
  --resource-group $RESOURCE_GROUP `
  --deployment-name $CHAT_DEPLOYMENT_NAME `
  --model-name $CHAT_MODEL_NAME `
  --model-version $CHAT_MODEL_VERSION `
  --model-format OpenAI `
  --sku-capacity 80 `
  --sku-name GlobalStandard

# ============================================================
Write-Host "`n`n========================================" -ForegroundColor Green
Write-Host "  ALL RESOURCES CREATED SUCCESSFULLY!" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Green

Write-Host "Add these to your env-example:`n" -ForegroundColor Yellow

Write-Host @"
# Azure Blob Storage
AZURE_STORAGE_CONNECTION_STRING=$STORAGE_CONN_STR
AZURE_STORAGE_CONTAINER_NAME=$CONTAINER_NAME

# Azure AI Search
AZURE_SEARCH_ENDPOINT=$SEARCH_ENDPOINT
AZURE_SEARCH_ADMIN_KEY=$SEARCH_KEY
AZURE_SEARCH_INDEX_NAME=$SEARCH_INDEX

# Microsoft AI Foundry 
AZURE_OPENAI_ENDPOINT=$OPENAI_ENDPOINT
AZURE_OPENAI_API_KEY=$OPENAI_KEY
AZURE_OPENAI_DEPLOYMENT_NAME=$CHAT_DEPLOYMENT_NAME
AZURE_OPENAI_EMBEDDING_DEPLOYMENT_NAME=text-embedding-ada-002
AZURE_OPENAI_API_VERSION=$OPENAI_API_VERSION

# Azure AI Speech
AZURE_SPEECH_KEY=$SPEECH_KEY
AZURE_SPEECH_REGION=$SPEECH_REGION
AZURE_SPEECH_DEFAULT_VOICE=en-US-JennyNeural
"@

Write-Host "`n========================================`n" -ForegroundColor Green


# env-example
$envContent = @"
# Azure Blob Storage
AZURE_STORAGE_CONNECTION_STRING=$STORAGE_CONN_STR
AZURE_STORAGE_CONTAINER_NAME=$CONTAINER_NAME

# Azure AI Search
AZURE_SEARCH_ENDPOINT=$SEARCH_ENDPOINT
AZURE_SEARCH_ADMIN_KEY=$SEARCH_KEY
AZURE_SEARCH_INDEX_NAME=$SEARCH_INDEX

# Microsoft AI Foundry 
AZURE_OPENAI_ENDPOINT=$OPENAI_ENDPOINT
AZURE_OPENAI_API_KEY=$OPENAI_KEY
AZURE_OPENAI_DEPLOYMENT_NAME=$CHAT_DEPLOYMENT_NAME
AZURE_OPENAI_EMBEDDING_DEPLOYMENT_NAME=text-embedding-ada-002
AZURE_OPENAI_API_VERSION=$OPENAI_API_VERSION

# Azure AI Speech
AZURE_SPEECH_KEY=$SPEECH_KEY
AZURE_SPEECH_REGION=$SPEECH_REGION
AZURE_SPEECH_DEFAULT_VOICE=en-US-JennyNeural

"@

$envPath = Join-Path $PSScriptRoot "..\env-example"
if (Test-Path $envPath) {
    Add-Content -Path $envPath -Value "`n$envContent"
    Write-Host "Appended Azure credentials to " -ForegroundColor Green
} else {
    Set-Content -Path $envPath -Value $envContent
    Write-Host "Created env-example with Azure credentials" -ForegroundColor Green
}
