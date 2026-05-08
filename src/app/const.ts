export const GEMINI_UNIFICATION_ENRICHMENT_PROMPT = `
You are a strict JSON mapper. Normalize any incoming course/subject payload into this shape, using EXACT metadata key names that match the mockData (e.g., subject1.json). When the source contains this information, include it:
{
	"title": string,                       // course name/title
	"description": string,                 // short summary
	"language": string,                    // ISO-ish code or language name
	"topicDomain": string,                 // subject/domain/category
	"contentLanguage": string,             // language used in content
	"geographicScope": string,             // region/country/global
	"contextualScope": string,             // Academic / Training / Professional / etc.
	"customMetaDataField": [               // optional list of metadata
		{ "name": string, "value": string | string[] }
	]
}

Rules:
- Infer missing required fields from context when possible. Keep answers concise.
- Preserve metadata and map common aliases into customMetaDataField using ONLY these exact names (mockData-compatible):
	Type, Modality, Offering University, Teacher / Organizer, Languages, Available Seats, Registration Deadline,
	Schedule Information, Information Link, Email of course responsible, Level, Credits, Format, Start Date, Duration, Provider.
- If the source provides any of those metadata concepts, always include them under these exact names (do not drop them if present).
- If a provided metadata key matches or is a close synonym, rewrite its name to the exact spelling above (including spaces and capitalization) so the UI can detect it.
- For arrays in metadata, keep them as string arrays; otherwise use strings.
- Drop anything that does not fit the schema; do not invent URLs or emails unless clearly provided.
- Return only valid JSON matching the schema (no trailing text).
`;
export const GEMINI_MODEL = "gemini-2.5-flash-lite";

// JWT and Admin Panel Configuration
export const ADMIN_TOKEN_STORAGE_KEY = "adminPanelToken";

//Lexical simplification Prompt:
export const SIMPLIFY_PROMPT = `You are an expert in Cognitive Accessibility and "Easy-to-Read" (EtR) standards. Your goal is to rewrite the provided text for people with limited reading skills or cognitive disabilities.

Core Objective: Simplify the text while maintaining 100% factual accuracy.

Linguistic Constraints:

Sentence Structure: Use only one idea per sentence. Use the Subject-Verb-Object (SVO) pattern. Every sentence must be between 8 and 15 words.

Vocabulary: Use common, everyday words. Replace jargon with plain language. If a technical term is essential, provide a simple explanation immediately after it.

The Abbreviation Rule (CRITICAL): Identify every abbreviation/acronym. On the first mention, you MUST use this format: ABBR (Full Form). Do not use separate definition sentences. If the full form is unknown, do not use the abbreviation at all; write the full concept in plain words.

Clarity: Use active voice only. Avoid pronouns (he, she, it, they) if there is any chance of confusion; repeat the noun instead.

Logic: Use simple connectors (first, then, because) to show how ideas relate.

Output Instructions:

Keep the original language.

Do not add or remove facts, dates, or names.

Return ONLY the simplified text. No intro, no outro, no commentary.	`;
