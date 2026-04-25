import { AzureOpenAI } from "openai";

let client: AzureOpenAI | null = null;

function getOpenAIClient(): AzureOpenAI {
  if (client) return client;

  const endpoint = process.env.AZURE_OPENAI_ENDPOINT;
  const apiKey = process.env.AZURE_OPENAI_API_KEY;
  const apiVersion = process.env.AZURE_OPENAI_API_VERSION || "2024-10-21";

  if (!endpoint) throw new Error("AZURE_OPENAI_ENDPOINT is not set");
  if (!apiKey) throw new Error("AZURE_OPENAI_API_KEY is not set");

  client = new AzureOpenAI({
    endpoint,
    apiKey,
    apiVersion,
  });

  return client;
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const openai = getOpenAIClient();
  const deploymentName = process.env.AZURE_OPENAI_EMBEDDING_DEPLOYMENT_NAME;
  if (!deploymentName) {
    throw new Error("AZURE_OPENAI_EMBEDDING_DEPLOYMENT_NAME is not set");
  }

  const endpoint = process.env.AZURE_OPENAI_ENDPOINT;
  const apiVersion = process.env.AZURE_OPENAI_API_VERSION;

  console.log("Embedding request:", {
    endpoint,
    deploymentName,
    apiVersion,
    expectedUrl: `${endpoint}/openai/deployments/${deploymentName}/embeddings?api-version=${apiVersion}`,
  });

  try {
    const response = await openai.embeddings.create({
      model: deploymentName,
      input: text,
    });

    return response.data[0].embedding;
  } catch (error: any) {
    console.error("Embedding error details:", {
      status: error?.status,
      message: error?.message,
      error: error?.error,
      errorMessage: error?.error?.message,
      url: error?.request?.url,
    });
    throw error;
  }
}

export async function chatCompletion(
  systemPrompt: string,
  userMessage: string,
): Promise<string> {
  const openai = getOpenAIClient();
  const deploymentName = process.env.AZURE_OPENAI_DEPLOYMENT_NAME;
  if (!deploymentName) {
    throw new Error("AZURE_OPENAI_DEPLOYMENT_NAME is not set");
  }

  const response = await openai.chat.completions.create({
    model: deploymentName,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    temperature: 0.3,
    max_tokens: 1024,
  });

  return response.choices[0]?.message?.content || "";
}
