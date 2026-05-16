import { BlobServiceClient, ContainerClient } from "@azure/storage-blob";

let containerClient: ContainerClient | null = null;

function getContainerClient(): ContainerClient {
  if (containerClient) return containerClient;

  const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
  const containerName = process.env.AZURE_STORAGE_CONTAINER_NAME;

  if (!connectionString) {
    throw new Error("AZURE_STORAGE_CONNECTION_STRING is not set");
  }
  if (!containerName) {
    throw new Error("AZURE_STORAGE_CONTAINER_NAME is not set");
  }

  const blobServiceClient =
    BlobServiceClient.fromConnectionString(connectionString);
  containerClient = blobServiceClient.getContainerClient(containerName);
  return containerClient;
}

export async function uploadBlob(
  blobName: string,
  data: Record<string, unknown>,
): Promise<string> {
  const client = getContainerClient();
  await client.createIfNotExists();

  const blockBlobClient = client.getBlockBlobClient(blobName);
  const content = JSON.stringify(data);

  await blockBlobClient.upload(content, Buffer.byteLength(content), {
    blobHTTPHeaders: { blobContentType: "application/json" },
  });

  return blockBlobClient.url;
}

export async function downloadBlob(
  blobName: string,
): Promise<Record<string, unknown> | null> {
  const client = getContainerClient();
  const blockBlobClient = client.getBlockBlobClient(blobName);

  const exists = await blockBlobClient.exists();
  if (!exists) return null;

  const response = await blockBlobClient.download(0);
  const body = await streamToString(response.readableStreamBody!);
  return JSON.parse(body);
}

async function streamToString(stream: NodeJS.ReadableStream): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf-8");
}

export async function listBlobs(): Promise<string[]> {
  const client = getContainerClient();
  await client.createIfNotExists();
  const blobs: string[] = [];
  for await (const blob of client.listBlobsFlat()) {
    blobs.push(blob.name);
  }
  return blobs;
}

export interface BlobSearchResult {
  document: {
    id: string;
    title: string;
    description: string;
    topicDomain: string;
    contentLanguage: string;
    geographicScope: string;
    contextualScope: string;
    customMetaDataField?: string;
  };
  score: number;
}

export async function searchBlobs(
  query: string,
  top: number = 100,
): Promise<BlobSearchResult[]> {
  const blobs = await listBlobs();
  const lowerQuery = query.toLowerCase();

  const blobFetches = blobs.map((name) =>
    downloadBlob(name).then((data) => ({ name, data })),
  );
  const allBlobsData = await Promise.all(blobFetches);

  const results: BlobSearchResult[] = [];

  for (const { name, data } of allBlobsData) {
    if (!data) continue;

    let isMatch = false;

    if (query.trim() === "") {
      isMatch = true; // match all if empty query
    } else {
      const textData = JSON.stringify(data).toLowerCase();
      if (textData.includes(lowerQuery)) {
        isMatch = true;
      }
    }

    if (isMatch) {
      results.push({
        document: {
          id: (data.id as string) || name.replace(".json", ""),
          title: (data.title as string) || "Untitled",
          description: (data.description as string) || "",
          topicDomain: (data.topicDomain as string) || "",
          contentLanguage: (data.contentLanguage as string) || "",
          geographicScope: (data.geographicScope as string) || "",
          contextualScope: (data.contextualScope as string) || "",
          customMetaDataField: (data.customMetaDataField as string) || "",
        },
        score: 1.0, // Blob search doesn't have native scoring
      });
    }

    if (results.length >= top) {
      break;
    }
  }

  return results;
}
