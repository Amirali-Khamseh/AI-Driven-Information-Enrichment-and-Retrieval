

# ---------- CONFIGURE THESE ----------
$RESOURCE_GROUP = "thesis-hybrid-search-rg"
$OPENAI_ACCOUNT = "thesis-hybrid-search-foundry"
$SPEECH_ACCOUNT = "thesishybridsearchspeech"
$LOCATION = "germanywestcentral"
# --------------------------------------

Write-Host "`n=== Confirm Resource Teardown ===" -ForegroundColor Yellow
Write-Host "This will delete ALL resources in resource group '$RESOURCE_GROUP'." -ForegroundColor Yellow

$confirmation = Read-Host "Type DELETE to continue"
if ($confirmation -ne "DELETE") {
  Write-Host "Teardown cancelled." -ForegroundColor Cyan
  exit 0
}

Write-Host "`n=== Step 1: Delete Resource Group ===" -ForegroundColor Cyan
az group delete `
  --name $RESOURCE_GROUP `
  --yes

if ($LASTEXITCODE -ne 0) {
  Write-Host "Resource group deletion failed." -ForegroundColor Red
  exit 1
}

Write-Host "`n=== Step 2: Purge AI Foundry Account ===" -ForegroundColor Cyan
az cognitiveservices account purge `
  --name $OPENAI_ACCOUNT `
  --resource-group $RESOURCE_GROUP `
  --location $LOCATION

if ($LASTEXITCODE -ne 0) {
  Write-Host "Purge skipped or failed (this can be normal if account is already purged)." -ForegroundColor DarkYellow
}

Write-Host "`n=== Step 3: Purge AI Speech Account ===" -ForegroundColor Cyan
az cognitiveservices account purge `
  --name $SPEECH_ACCOUNT `
  --resource-group $RESOURCE_GROUP `
  --location $LOCATION

if ($LASTEXITCODE -ne 0) {
  Write-Host "Speech purge skipped or failed (this can be normal if account is already purged)." -ForegroundColor DarkYellow
}

Write-Host "`n========================================" -ForegroundColor Green
Write-Host "  ALL AZURE RESOURCES DESTROYED" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Green
