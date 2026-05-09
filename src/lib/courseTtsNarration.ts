export interface CourseTtsNarrationInput {
  title: string;
  description: string;
  topicDomain: string;
  contentLanguage: string;
  geographicScope: string;
  contextualScope: string;
}

const CHUNK_REGEX = /[^,;.!?]+[,;.!?]?/g;

export function splitNarrationTextIntoChunks(text: string): string[] {
  const chunks = text.match(CHUNK_REGEX);
  if (!chunks) {
    const normalized = text.trim();
    return normalized ? [normalized] : [];
  }

  return chunks.map((chunk) => chunk.trim()).filter(Boolean);
}

export function buildCourseTtsNarrationSentences(
  params: CourseTtsNarrationInput,
): string[] {
  return [
    `Result title: ${params.title}.`,
    `Summary: ${params.description}.`,
    `This topic belongs to ${params.topicDomain}.`,
    `Language: ${params.contentLanguage}.`,
    `Geographic scope: ${params.geographicScope}.`,
    `Contextual scope: ${params.contextualScope}.`,
  ];
}

export function buildCourseTtsNarrationChunks(
  params: CourseTtsNarrationInput,
): string[] {
  return buildCourseTtsNarrationSentences(params).flatMap((sentence) =>
    splitNarrationTextIntoChunks(sentence),
  );
}

export function buildCourseTtsNarrationText(
  params: CourseTtsNarrationInput,
): string {
  return buildCourseTtsNarrationSentences(params).join(" ");
}
