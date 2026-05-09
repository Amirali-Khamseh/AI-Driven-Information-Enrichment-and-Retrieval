# Thesis project

## AI-based information enrichment, retrieval, and accessible presentation workflow.

# Azure resource creation [win]

0- Azure CLI installed
1- `az login` / `az login --use-device-code`
2- cd [PROJECT_DIR]
3- Run

```
powershell -ExecutionPolicy Bypass -File .\scripts\provision-azure.ps1
```

Once resources are created, you will get a message as follows:

```
========================================
  ALL RESOURCES CREATED SUCCESSFULLY!
========================================
```

In your `env-example` file, the credentials are created for Azure services. Please copy them and put them in the `.env` file in the root of the project. (In case there is an error and you do not see these values in the `env-example`, a copy of the credentials is visible in the terminal where you ran the provision script.)

Besides Azure credentials, the rest of the credentials can be safely copied from `env-example` except `GEMINI_API_KEY`. Please populate this field with your private API key.
You can get one for free for simple use cases at https://aistudio.google.com/api-keys.

Please note that a free API key can be limited in functionality and, for instance, it is not suitable for running the integration tests.

Please keep in mind to clean up your resources after you are done visiting and testing the app, as these services can be quite costly if left running for non-production purposes. Delete all your resources at once by running the following command in your PowerShell terminal via Azure CLI.

Destroy all provisioned Azure resources:

```
powershell -ExecutionPolicy Bypass -File .\scripts\destroy-azure.ps1
```

## Running the app

```
docker compose up
```

## Call the seed endpoint to get the predefined data

```
POST localhost:3000/api/seed
```
