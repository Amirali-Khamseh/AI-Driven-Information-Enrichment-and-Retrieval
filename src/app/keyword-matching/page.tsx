"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Search,
  ArrowRight,
  Bot,
  Minus,
  Plus,
  Play,
  Square,
  Pause,
  RotateCcw,
  Volume1,
  Volume2,
  VolumeX,
  Volume,
  Sparkles,
  ChevronDown,
  SlidersHorizontal,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { RagChatDialog } from "@/components/rag-chat-dialog";
import {
  buildCourseTtsNarrationChunks,
  splitNarrationTextIntoChunks,
} from "@/lib/courseTtsNarration";
import { cn } from "@/lib/utils";
import { useVisitorTracking } from "@/hooks/use-visitor-tracking";

interface SearchDoc {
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
  rerankerScore?: number;
}

interface ParsedCustomMetadata {
  type: string[];
  modality: string[];
  languages: string[];
  offeringUniversity: string[];
}

type AvatarKey = "student" | "guide" | "mentor" | "researcher";
type VoiceKey = "jenny" | "aria" | "guy" | "davis";

const AVATAR_OPTIONS: { key: AvatarKey; label: string; initials: string }[] = [
  { key: "student", label: "Student", initials: "ST" },
  { key: "guide", label: "Guide", initials: "GD" },
  { key: "mentor", label: "Mentor", initials: "MN" },
  { key: "researcher", label: "Researcher", initials: "RS" },
];

const VOICE_OPTIONS: { key: VoiceKey; label: string; voiceName: string }[] = [
  { key: "jenny", label: "Jenny (Default)", voiceName: "en-US-JennyNeural" },
  { key: "aria", label: "Aria", voiceName: "en-US-AriaNeural" },
  { key: "guy", label: "Guy", voiceName: "en-US-GuyNeural" },
  { key: "davis", label: "Davis", voiceName: "en-US-DavisNeural" },
];

const AVATAR_VOICE_DEFAULTS: Record<AvatarKey, VoiceKey> = {
  student: "jenny",
  guide: "aria",
  mentor: "davis",
  researcher: "guy",
};

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5] as const;
const PLAYBACK_SUPERSEDED_ERROR = "PLAYBACK_SUPERSEDED";
const AUDIO_START_ALERT_CHUNKS = [
  "The audio will start in 5 seconds.",
  "Please turn off your screen reader audio.",
  "Please turn off your screen reader audio.",
  "5.",
  "4.",
  "3.",
  "2.",
  "1.",
  "And starts.",
] as const;
const AUDIO_END_ALERT_CHUNKS = [
  "Please turn on your screen readers audio.",
  "Please turn on your screen readers audio.",
] as const;
const ALL_FILTER_VALUE = "all";
const CUSTOM_METADATA_ENTRY_SPLIT_PATTERN =
  /\s+\|\s+|(?<=\S)\.\s+(?=[A-Za-z][A-Za-z /-]{1,60}:)/;

const CUSTOM_METADATA_KEYS = {
  type: "Type",
  modality: "Modality",
  languages: "Languages",
  offeringUniversity: "Offering University",
} as const;

const EMPTY_PARSED_CUSTOM_METADATA: ParsedCustomMetadata = {
  type: [],
  modality: [],
  languages: [],
  offeringUniversity: [],
};

type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

function formatPlaybackSpeed(speed: number): string {
  const raw = speed.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return `${raw}x`;
}

function withTerminalPunctuation(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function hashText(text: string): string {
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) | 0;
  }

  return Math.abs(hash).toString(36);
}

function isSimplifiedResultId(resultId: string | null | undefined): boolean {
  return Boolean(resultId && resultId.includes(":simplified:"));
}

function buildNarrationChunksFromText(text: string): string[] {
  const normalized = withTerminalPunctuation(text);
  if (!normalized) return [];
  return splitNarrationTextIntoChunks(normalized);
}

function buildGuidedNarrationChunks(contentChunks: string[]): string[] {
  const normalizedContentChunks = contentChunks
    .map(withTerminalPunctuation)
    .filter(Boolean);

  if (!normalizedContentChunks.length) return [];

  return [
    ...AUDIO_START_ALERT_CHUNKS,
    ...normalizedContentChunks,
    ...AUDIO_END_ALERT_CHUNKS,
  ];
}

function uniqueSorted(values: string[]): string[] {
  return Array.from(
    new Set(values.map((value) => value.trim()).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b));
}

function splitCustomMetadataEntries(metadataText: any): string[] {
  if (typeof metadataText !== "string") {
    if (Array.isArray(metadataText)) {
      return metadataText.map(String);
    }
    try {
      metadataText = JSON.stringify(metadataText);
    } catch {
      metadataText = String(metadataText);
    }
  }
  return metadataText
    .split(CUSTOM_METADATA_ENTRY_SPLIT_PATTERN)
    .map((entry: string) => entry.trim())
    .filter(Boolean);
}

function parseCustomMetadataField(metadataText?: string): ParsedCustomMetadata {
  const parsed: ParsedCustomMetadata = {
    type: [],
    modality: [],
    languages: [],
    offeringUniversity: [],
  };

  if (!metadataText) {
    return parsed;
  }

  for (const entry of splitCustomMetadataEntries(metadataText)) {
    const separatorIndex = entry.indexOf(":");
    if (separatorIndex <= 0) continue;

    const fieldName = entry.slice(0, separatorIndex).trim();
    const rawValue = entry.slice(separatorIndex + 1).trim();
    if (!rawValue) continue;

    if (fieldName === CUSTOM_METADATA_KEYS.type) {
      parsed.type.push(rawValue);
      continue;
    }

    if (fieldName === CUSTOM_METADATA_KEYS.modality) {
      parsed.modality.push(rawValue);
      continue;
    }

    if (fieldName === CUSTOM_METADATA_KEYS.offeringUniversity) {
      parsed.offeringUniversity.push(rawValue);
      continue;
    }

    if (fieldName === CUSTOM_METADATA_KEYS.languages) {
      parsed.languages.push(
        ...rawValue
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
      );
    }
  }

  return {
    type: uniqueSorted(parsed.type),
    modality: uniqueSorted(parsed.modality),
    languages: uniqueSorted(parsed.languages),
    offeringUniversity: uniqueSorted(parsed.offeringUniversity),
  };
}

export default function KeywordMatchingPage() {
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [selectedResult, setSelectedResult] = useState<SearchDoc | null>(null);
  const [playingResultId, setPlayingResultId] = useState<string | null>(null);
  const [audioLoadingResultId, setAudioLoadingResultId] = useState<
    string | null
  >(null);
  const [audioStatus, setAudioStatus] = useState("");
  const [volume, setVolume] = useState(70);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [activeChunkIndex, setActiveChunkIndex] = useState(-1);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [avatar, setAvatar] = useState<AvatarKey>("student");
  const [voice, setVoice] = useState<VoiceKey>("jenny");
  const [controlOpenId, setControlOpenId] = useState<string | null>(null);
  const [simplifyOpen, setSimplifyOpen] = useState(false);
  const [simplifyControlOpen, setSimplifyControlOpen] = useState(false);
  const [simplifyResult, setSimplifyResult] = useState<SearchDoc | null>(null);
  const [simplifiedText, setSimplifiedText] = useState("");
  const [simplifyLoading, setSimplifyLoading] = useState(false);
  const [simplifyError, setSimplifyError] = useState("");
  const [selectedTopicDomain, setSelectedTopicDomain] =
    useState(ALL_FILTER_VALUE);
  const [selectedType, setSelectedType] = useState(ALL_FILTER_VALUE);
  const [selectedModality, setSelectedModality] = useState(ALL_FILTER_VALUE);
  const [selectedLanguage, setSelectedLanguage] = useState(ALL_FILTER_VALUE);
  const [selectedUniversity, setSelectedUniversity] =
    useState(ALL_FILTER_VALUE);

  useVisitorTracking();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playbackTokenRef = useRef(0);
  const playbackSpeedRef = useRef<PlaybackSpeed>(1);
  const activeResultRef = useRef<SearchDoc | null>(null);
  const chunkQueueRef = useRef<string[]>([]);
  const activeChunkIndexRef = useRef(-1);
  const chunkAudioUrlCacheRef = useRef<Map<number, string>>(new Map());
  const chunkAudioFetchesRef = useRef<Map<number, Promise<string>>>(new Map());
  const playChunkAtIndexRef = useRef<
    ((index: number, token: number, result: SearchDoc) => Promise<void>) | null
  >(null);
  const selectedAvatar = AVATAR_OPTIONS.find((option) => option.key === avatar);
  const selectedVoice = VOICE_OPTIONS.find((option) => option.key === voice);
  const parsedMetadataByResultId = useMemo(() => {
    const parsedMap = new Map<string, ParsedCustomMetadata>();

    for (const result of searchResults) {
      parsedMap.set(
        result.document.id,
        parseCustomMetadataField(result.document.customMetaDataField),
      );
    }

    return parsedMap;
  }, [searchResults]);

  const topicDomainOptions = useMemo(
    () =>
      uniqueSorted(searchResults.map((result) => result.document.topicDomain)),
    [searchResults],
  );

  const typeOptions = useMemo(
    () =>
      uniqueSorted(
        searchResults.flatMap(
          (result) =>
            parsedMetadataByResultId.get(result.document.id)?.type ?? [],
        ),
      ),
    [parsedMetadataByResultId, searchResults],
  );

  const modalityOptions = useMemo(
    () =>
      uniqueSorted(
        searchResults.flatMap(
          (result) =>
            parsedMetadataByResultId.get(result.document.id)?.modality ?? [],
        ),
      ),
    [parsedMetadataByResultId, searchResults],
  );

  const languageOptions = useMemo(
    () =>
      uniqueSorted(
        searchResults.flatMap(
          (result) =>
            parsedMetadataByResultId.get(result.document.id)?.languages ?? [],
        ),
      ),
    [parsedMetadataByResultId, searchResults],
  );

  const universityOptions = useMemo(
    () =>
      uniqueSorted(
        searchResults.flatMap(
          (result) =>
            parsedMetadataByResultId.get(result.document.id)
              ?.offeringUniversity ?? [],
        ),
      ),
    [parsedMetadataByResultId, searchResults],
  );

  const activeFilterCount =
    (selectedTopicDomain !== ALL_FILTER_VALUE ? 1 : 0) +
    (selectedType !== ALL_FILTER_VALUE ? 1 : 0) +
    (selectedModality !== ALL_FILTER_VALUE ? 1 : 0) +
    (selectedLanguage !== ALL_FILTER_VALUE ? 1 : 0) +
    (selectedUniversity !== ALL_FILTER_VALUE ? 1 : 0);

  const hasActiveFilters = activeFilterCount > 0;

  const filteredResults = useMemo(() => {
    return searchResults.filter((result) => {
      const parsedMetadata =
        parsedMetadataByResultId.get(result.document.id) ??
        EMPTY_PARSED_CUSTOM_METADATA;

      return (
        (selectedTopicDomain === ALL_FILTER_VALUE ||
          result.document.topicDomain === selectedTopicDomain) &&
        (selectedType === ALL_FILTER_VALUE ||
          parsedMetadata.type.includes(selectedType)) &&
        (selectedModality === ALL_FILTER_VALUE ||
          parsedMetadata.modality.includes(selectedModality)) &&
        (selectedLanguage === ALL_FILTER_VALUE ||
          parsedMetadata.languages.includes(selectedLanguage)) &&
        (selectedUniversity === ALL_FILTER_VALUE ||
          parsedMetadata.offeringUniversity.includes(selectedUniversity))
      );
    });
  }, [
    parsedMetadataByResultId,
    searchResults,
    selectedLanguage,
    selectedModality,
    selectedTopicDomain,
    selectedType,
    selectedUniversity,
  ]);

  function resetFilters() {
    setSelectedTopicDomain(ALL_FILTER_VALUE);
    setSelectedType(ALL_FILTER_VALUE);
    setSelectedModality(ALL_FILTER_VALUE);
    setSelectedLanguage(ALL_FILTER_VALUE);
    setSelectedUniversity(ALL_FILTER_VALUE);
  }

  function isSupersededPlaybackError(error: unknown): boolean {
    return (
      error instanceof Error && error.message === PLAYBACK_SUPERSEDED_ERROR
    );
  }

  function revokeChunkAudioUrls() {
    for (const url of chunkAudioUrlCacheRef.current.values()) {
      URL.revokeObjectURL(url);
    }

    chunkAudioUrlCacheRef.current.clear();
  }

  function clearChunkPlaybackRefs() {
    activeResultRef.current = null;
    chunkQueueRef.current = [];
    activeChunkIndexRef.current = -1;
    setActiveChunkIndex(-1);
  }

  function cancelActiveChunkPlayback() {
    playbackTokenRef.current += 1;
    chunkAudioFetchesRef.current.clear();
    revokeChunkAudioUrls();
    clearChunkPlaybackRefs();

    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      audio.removeAttribute("src");
      audio.load();
    }

    setAudioLoadingResultId(null);
    setPlayingResultId(null);
    setIsAudioPlaying(false);
  }

  async function getChunkAudioUrl(
    result: SearchDoc,
    chunkText: string,
    chunkIndex: number,
    token: number,
  ): Promise<string> {
    const cached = chunkAudioUrlCacheRef.current.get(chunkIndex);
    if (cached) {
      return cached;
    }

    const pending = chunkAudioFetchesRef.current.get(chunkIndex);
    if (pending) {
      return pending;
    }

    const request = (async () => {
      const response = await fetch(buildTtsUrl(result, chunkText), {
        cache: "no-store",
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          errorText || `TTS request failed with status ${response.status}`,
        );
      }

      const blob = await response.blob();
      if (!blob.size) {
        throw new Error("Received empty audio data for chunk playback.");
      }

      const objectUrl = URL.createObjectURL(blob);
      if (token !== playbackTokenRef.current) {
        URL.revokeObjectURL(objectUrl);
        throw new Error(PLAYBACK_SUPERSEDED_ERROR);
      }

      chunkAudioUrlCacheRef.current.set(chunkIndex, objectUrl);
      return objectUrl;
    })().finally(() => {
      chunkAudioFetchesRef.current.delete(chunkIndex);
    });

    chunkAudioFetchesRef.current.set(chunkIndex, request);
    return request;
  }

  async function prefetchChunk(
    result: SearchDoc,
    chunkIndex: number,
    token: number,
  ) {
    if (token !== playbackTokenRef.current) return;

    const chunks = chunkQueueRef.current;
    if (chunkIndex < 0 || chunkIndex >= chunks.length) return;

    try {
      await getChunkAudioUrl(result, chunks[chunkIndex], chunkIndex, token);
    } catch (error) {
      if (!isSupersededPlaybackError(error)) {
        console.error("Chunk prefetch failed:", error);
      }
    }
  }

  async function playChunkAtIndex(
    index: number,
    token: number,
    result: SearchDoc,
  ) {
    const audio = audioRef.current;
    const chunks = chunkQueueRef.current;

    if (!audio || token !== playbackTokenRef.current) return;
    if (index < 0 || index >= chunks.length) return;

    setAudioLoadingResultId(result.document.id);

    try {
      const chunkAudioUrl = await getChunkAudioUrl(
        result,
        chunks[index],
        index,
        token,
      );

      if (token !== playbackTokenRef.current) return;

      audio.pause();
      audio.currentTime = 0;
      audio.src = chunkAudioUrl;
      audio.playbackRate = playbackSpeedRef.current;

      activeResultRef.current = result;
      activeChunkIndexRef.current = index;
      setActiveChunkIndex(index);
      setPlayingResultId(result.document.id);
      setAudioLoadingResultId(null);

      await audio.play();

      setAudioStatus(
        `Playing section ${index + 1} of ${chunks.length} for ${result.document.title}.`,
      );

      void prefetchChunk(result, index + 1, token);
    } catch (error) {
      if (isSupersededPlaybackError(error)) return;

      setAudioLoadingResultId(null);
      setPlayingResultId(null);
      setIsAudioPlaying(false);
      activeChunkIndexRef.current = -1;
      setActiveChunkIndex(-1);
      setAudioStatus("Unable to start audio playback.");
      console.error("Chunk playback failed:", error);
    }
  }

  playChunkAtIndexRef.current = playChunkAtIndex;

  useEffect(() => {
    const audio = new Audio();
    const chunkAudioFetches = chunkAudioFetchesRef.current;

    audioRef.current = audio;
    audio.playbackRate = 1;
    audio.volume = 0.7;

    function handlePlay() {
      setIsAudioPlaying(true);
    }

    function handlePause() {
      setIsAudioPlaying(false);
    }

    function handleEnded() {
      const currentResult = activeResultRef.current;
      const chunks = chunkQueueRef.current;
      const nextIndex = activeChunkIndexRef.current + 1;

      if (!currentResult || !chunks.length) {
        clearChunkPlaybackRefs();
        setPlayingResultId(null);
        setAudioLoadingResultId(null);
        setAudioStatus("Audio explanation finished.");
        return;
      }

      if (nextIndex >= chunks.length) {
        chunkAudioFetches.clear();
        revokeChunkAudioUrls();
        clearChunkPlaybackRefs();
        setPlayingResultId(null);
        setAudioLoadingResultId(null);
        setAudioStatus("Audio explanation finished.");
        return;
      }

      const playChunk = playChunkAtIndexRef.current;
      if (!playChunk) return;

      void playChunk(nextIndex, playbackTokenRef.current, currentResult);
    }

    function handleError() {
      chunkAudioFetches.clear();
      revokeChunkAudioUrls();
      clearChunkPlaybackRefs();
      setPlayingResultId(null);
      setAudioLoadingResultId(null);
      setIsAudioPlaying(false);
      setAudioStatus("Could not play audio explanation.");
    }

    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);

    return () => {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
      chunkAudioFetches.clear();
      revokeChunkAudioUrls();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!audioRef.current) return;
    audioRef.current.volume = (isMuted ? 0 : volume) / 100;
  }, [isMuted, volume]);

  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
    if (!audioRef.current) return;
    audioRef.current.playbackRate = playbackSpeed;
  }, [playbackSpeed]);

  useEffect(() => {
    if (
      selectedTopicDomain !== ALL_FILTER_VALUE &&
      !topicDomainOptions.includes(selectedTopicDomain)
    ) {
      setSelectedTopicDomain(ALL_FILTER_VALUE);
    }

    if (
      selectedType !== ALL_FILTER_VALUE &&
      !typeOptions.includes(selectedType)
    ) {
      setSelectedType(ALL_FILTER_VALUE);
    }

    if (
      selectedModality !== ALL_FILTER_VALUE &&
      !modalityOptions.includes(selectedModality)
    ) {
      setSelectedModality(ALL_FILTER_VALUE);
    }

    if (
      selectedUniversity !== ALL_FILTER_VALUE &&
      !universityOptions.includes(selectedUniversity)
    ) {
      setSelectedUniversity(ALL_FILTER_VALUE);
    }

    if (
      selectedLanguage !== ALL_FILTER_VALUE &&
      !languageOptions.includes(selectedLanguage)
    ) {
      setSelectedLanguage(ALL_FILTER_VALUE);
    }
  }, [
    languageOptions,
    modalityOptions,
    selectedLanguage,
    selectedModality,
    selectedTopicDomain,
    selectedType,
    selectedUniversity,
    topicDomainOptions,
    typeOptions,
    universityOptions,
  ]);

  async function fetchSearchResults(searchQuery?: string) {
    setLoading(true);

    try {
      const params = new URLSearchParams({ top: "100" });
      const normalizedQuery = searchQuery?.trim();

      if (normalizedQuery) {
        params.set("q", normalizedQuery);
      }

      const res = await fetch(`/api/search-blob?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();

      if (data.success && Array.isArray(data.results)) {
        setSearchResults(data.results);
        return;
      }

      setSearchResults([]);
    } catch (err) {
      console.error("Request failed:", err);
      setSearchResults([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchSearchResults();
  }, []);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    await fetchSearchResults(query);
  }

  function handleChatClick(result: SearchDoc) {
    setSelectedResult(result);
    setChatOpen(true);
  }

  function buildSimplifyPayload(result: SearchDoc): string {
    return `${result.document.title}\n\n${result.document.description}`;
  }

  async function simplifyTextFor(result: SearchDoc) {
    if (isSimplifiedResultId(activeResultRef.current?.document.id)) {
      cancelActiveChunkPlayback();
      setAudioStatus("Audio explanation stopped for simplified explanation.");
    }

    setSimplifiedText("");
    setSimplifyError("");
    setSimplifyLoading(true);

    try {
      const res = await fetch("/api/simplify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: buildSimplifyPayload(result) }),
      });

      const data = await res.json();

      if (data.success && typeof data.simplified === "string") {
        const cleaned = data.simplified.replace(/\*\*?/g, "");
        setSimplifiedText(cleaned);
      } else {
        setSimplifyError(
          data.message || "Unable to simplify this content right now.",
        );
      }
    } catch (err) {
      console.error("Simplify request failed:", err);
      setSimplifyError("Sorry, something went wrong while simplifying.");
    } finally {
      setSimplifyLoading(false);
    }
  }

  function handleSimplifyOpenChange(open: boolean) {
    setSimplifyOpen(open);
    if (!open) {
      setSimplifyControlOpen(false);

      if (isSimplifiedResultId(activeResultRef.current?.document.id)) {
        cancelActiveChunkPlayback();
        setAudioStatus("Audio explanation stopped for simplified explanation.");
      }

      setSimplifyResult(null);
      setSimplifiedText("");
      setSimplifyError("");
      setSimplifyLoading(false);
    }
  }

  async function handleSimplify(result: SearchDoc) {
    setSimplifyResult(result);
    setSimplifyOpen(true);
    setSimplifyControlOpen(false);

    await simplifyTextFor(result);
  }

  function buildTtsUrl(result: SearchDoc, text?: string): string {
    const params = new URLSearchParams({
      title: result.document.title,
      description: result.document.description,
      topicDomain: result.document.topicDomain,
      contentLanguage: result.document.contentLanguage,
      geographicScope: result.document.geographicScope,
      contextualScope: result.document.contextualScope,
      voiceName: selectedVoice?.voiceName ?? "en-US-JennyNeural",
    });

    if (text) {
      params.set("text", text);
    }

    return `/api/tts?${params.toString()}`;
  }

  function buildNarrationChunks(result: SearchDoc): string[] {
    return buildCourseTtsNarrationChunks({
      title: result.document.title,
      description: result.document.description,
      topicDomain: result.document.topicDomain,
      contentLanguage: result.document.contentLanguage,
      geographicScope: result.document.geographicScope,
      contextualScope: result.document.contextualScope,
    });
  }

  async function handlePlayExplain(
    result: SearchDoc,
    narrationChunksOverride?: string[],
  ) {
    const audio = audioRef.current;
    if (!audio) return;

    const isCurrentResult =
      activeResultRef.current?.document.id === result.document.id;

    if (isCurrentResult && chunkQueueRef.current.length > 0) {
      if (audio.paused) {
        try {
          audio.playbackRate = playbackSpeedRef.current;
          await audio.play();

          const section = activeChunkIndexRef.current + 1;
          const totalSections = chunkQueueRef.current.length;

          setAudioStatus(
            `Resuming section ${section} of ${totalSections} for ${result.document.title}.`,
          );
        } catch (error) {
          setAudioStatus("Unable to resume audio playback.");
          console.error("Audio resume failed:", error);
        }

        return;
      }

      cancelActiveChunkPlayback();
      setAudioStatus("Audio explanation stopped.");
      return;
    }

    const narrationChunks =
      narrationChunksOverride ?? buildNarrationChunks(result);
    if (!narrationChunks.length) {
      setAudioStatus("No readable text is available for this result.");
      return;
    }

    const guidedNarrationChunks = buildGuidedNarrationChunks(narrationChunks);
    if (!guidedNarrationChunks.length) {
      setAudioStatus("No readable text is available for this result.");
      return;
    }

    cancelActiveChunkPlayback();
    chunkQueueRef.current = guidedNarrationChunks;
    activeResultRef.current = result;

    const playbackToken = playbackTokenRef.current;
    const narrationSentenceCount = narrationChunks.length;

    setAudioLoadingResultId(result.document.id);
    setAudioStatus(
      `Loading ${narrationSentenceCount} narration sections for ${result.document.title} with start and end alerts.`,
    );

    await playChunkAtIndex(0, playbackToken, result);
  }

  function handlePause(result: SearchDoc) {
    const audio = audioRef.current;
    const activeResult = activeResultRef.current;

    if (!audio) return;

    if (!activeResult) {
      setAudioStatus(`No active audio to pause for ${result.document.title}.`);
      return;
    }

    if (audio.paused) {
      setAudioStatus(
        `Audio is already paused for ${activeResult.document.title}.`,
      );
      return;
    }

    audio.pause();

    const section = activeChunkIndexRef.current + 1;
    const totalSections = chunkQueueRef.current.length;

    if (section > 0 && totalSections > 0) {
      setAudioStatus(
        `Paused section ${section} of ${totalSections} for ${activeResult.document.title}.`,
      );
      return;
    }

    setAudioStatus(`Paused audio for ${activeResult.document.title}.`);
  }

  async function handleRestart(
    result: SearchDoc,
    narrationChunksOverride?: string[],
  ) {
    const narrationChunks =
      narrationChunksOverride ?? buildNarrationChunks(result);
    if (!narrationChunks.length) {
      setAudioStatus("No readable text is available for this result.");
      return;
    }

    const guidedNarrationChunks = buildGuidedNarrationChunks(narrationChunks);
    if (!guidedNarrationChunks.length) {
      setAudioStatus("No readable text is available for this result.");
      return;
    }

    const isSame = activeResultRef.current?.document.id === result.document.id;

    cancelActiveChunkPlayback();
    chunkQueueRef.current = guidedNarrationChunks;
    activeResultRef.current = result;

    const playbackToken = playbackTokenRef.current;
    const narrationSentenceCount = narrationChunks.length;
    setAudioLoadingResultId(result.document.id);
    setAudioStatus(
      `Restarting with ${narrationSentenceCount} narration sections for ${result.document.title} plus start and end alerts.`,
    );

    await playChunkAtIndex(0, playbackToken, result);

    if (!isSame) {
      setControlOpenId(result.document.id);
    }
  }

  function adjustVolume(delta: number) {
    setIsMuted(false);
    setVolume((prev) => {
      const next = Math.max(0, Math.min(100, prev + delta));
      setAudioStatus(`Volume set to ${next}%.`);
      return next;
    });
  }

  function adjustPlaybackSpeed(step: -1 | 1) {
    const currentIndex = PLAYBACK_SPEEDS.indexOf(playbackSpeed);
    const safeIndex = currentIndex === -1 ? 1 : currentIndex;
    const nextIndex = Math.max(
      0,
      Math.min(PLAYBACK_SPEEDS.length - 1, safeIndex + step),
    );
    const next = PLAYBACK_SPEEDS[nextIndex];

    if (next === playbackSpeed) return;

    setPlaybackSpeed(next);
    setAudioStatus(
      `Playback speed set to ${formatPlaybackSpeed(next)} for current and upcoming sections.`,
    );
  }

  const hasSearchResults = searchResults.length > 0;
  const hasFilteredResults = filteredResults.length > 0;
  const canDecreaseSpeed = playbackSpeed > PLAYBACK_SPEEDS[0];
  const canIncreaseSpeed =
    playbackSpeed < PLAYBACK_SPEEDS[PLAYBACK_SPEEDS.length - 1];

  const simplifiedTextForAudio = simplifiedText.trim();
  const simplifiedNarrationChunks = simplifiedTextForAudio
    ? buildNarrationChunksFromText(simplifiedTextForAudio)
    : [];
  const simplifiedGuidedNarrationChunks = buildGuidedNarrationChunks(
    simplifiedNarrationChunks,
  );
  const simplifiedAudioResult: SearchDoc | null =
    simplifyResult && simplifiedGuidedNarrationChunks.length > 0
      ? {
          document: {
            ...simplifyResult.document,
            id: `${simplifyResult.document.id}:simplified:${hashText(simplifiedTextForAudio)}`,
            description: simplifiedTextForAudio,
          },
          score: simplifyResult.score,
          rerankerScore: simplifyResult.rerankerScore,
        }
      : null;
  const simplifiedIsLoading =
    simplifiedAudioResult !== null &&
    audioLoadingResultId === simplifiedAudioResult.document.id;
  const simplifiedIsPlaying =
    simplifiedAudioResult !== null &&
    playingResultId === simplifiedAudioResult.document.id;
  const simplifiedIsBusyWithAnother =
    simplifiedAudioResult !== null &&
    audioLoadingResultId !== null &&
    audioLoadingResultId !== simplifiedAudioResult.document.id;
  const simplifiedIsCurrentResultAudio =
    simplifiedAudioResult !== null &&
    activeResultRef.current?.document.id === simplifiedAudioResult.document.id;
  const simplifiedHighlightedChunkIndex = simplifiedIsCurrentResultAudio
    ? activeChunkIndex
    : -1;

  return (
    <>
      <Header />
      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          "min-h-screen",
          highContrast && "contrast-125 saturate-125",
          largeText && "text-base",
        )}
      >
        {/* Hero — matches site's primary-bg hero style */}
        <section className="relative bg-primary pt-40 pb-32 px-6 overflow-hidden">
          {/* Subtle texture overlay matching the hero section */}
          <div className="absolute inset-0 bg-primary/90" />
          <div className="relative z-10 max-w-7xl mx-auto">
            <p className="text-primary-foreground/70 text-sm tracking-[0.3em] uppercase mb-4">
              Keyword Matching Explorer
            </p>
            <h1 className="text-5xl md:text-6xl lg:text-7xl font-light text-primary-foreground leading-[1.1] tracking-tight max-w-3xl">
              Keyword <span className="font-medium italic">Matching</span>
            </h1>
            <p className="mt-6 text-primary-foreground/80 text-lg md:text-xl max-w-xl leading-relaxed">
              Search subjects across the alliance or ask an AI-powered question
              to find exactly what you need.
            </p>
          </div>
        </section>

        {/* Search Bar — sits on the boundary, card-lifted */}
        <section className="bg-background py-16 px-6">
          <div className="max-w-7xl mx-auto">
            <div className="rounded-3xl border border-border/60 bg-linear-to-br from-background via-background to-muted/40 p-5 md:p-6 shadow-[0_24px_55px_-35px_rgba(0,0,0,0.4)]">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border/60 pb-4">
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <SlidersHorizontal className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">
                      Discovery Controls
                    </p>
                    <p className="mt-1 text-sm text-foreground/85">
                      Search first or filter instantly from all available course
                      data.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="h-8 px-3 text-xs">
                    {hasSearchResults
                      ? `${filteredResults.length}/${searchResults.length}`
                      : "0/0"}
                  </Badge>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={resetFilters}
                    disabled={!hasActiveFilters}
                    className="h-8"
                  >
                    Reset filters
                  </Button>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <form
                  onSubmit={handleSearch}
                  className="space-y-3 rounded-2xl border border-border/60 bg-background/80 p-3"
                  role="search"
                  aria-label="Search courses"
                >
                  <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                    Search Box
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <label htmlFor="course-search-input" className="sr-only">
                        Search courses
                      </label>
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="course-search-input"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search for your course"
                        className="h-10 border-border/70 bg-background pl-9"
                        autoFocus
                        aria-describedby="course-search-help"
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={loading}
                      className="sm:min-w-28"
                    >
                      {loading ? <Spinner className="size-4" /> : "Search"}
                    </Button>
                  </div>
                </form>
                <p id="course-search-help" className="sr-only">
                  Enter a topic, skill, or subject and press Search.
                </p>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">
                      Topic Domain
                    </label>
                    <div className="relative">
                      <select
                        value={selectedTopicDomain}
                        onChange={(event) =>
                          setSelectedTopicDomain(event.target.value)
                        }
                        className="h-10 w-full appearance-none rounded-xl border border-border/70 bg-background/90 px-3 pr-9 text-sm shadow-sm outline-none ring-primary/25 transition focus:ring"
                      >
                        <option value={ALL_FILTER_VALUE}>All topics</option>
                        {topicDomainOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">
                      Type
                    </label>
                    <div className="relative">
                      <select
                        value={selectedType}
                        onChange={(event) =>
                          setSelectedType(event.target.value)
                        }
                        className="h-10 w-full appearance-none rounded-xl border border-border/70 bg-background/90 px-3 pr-9 text-sm shadow-sm outline-none ring-primary/25 transition focus:ring"
                      >
                        <option value={ALL_FILTER_VALUE}>All types</option>
                        {typeOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">
                      Modality
                    </label>
                    <div className="relative">
                      <select
                        value={selectedModality}
                        onChange={(event) =>
                          setSelectedModality(event.target.value)
                        }
                        className="h-10 w-full appearance-none rounded-xl border border-border/70 bg-background/90 px-3 pr-9 text-sm shadow-sm outline-none ring-primary/25 transition focus:ring"
                      >
                        <option value={ALL_FILTER_VALUE}>All modalities</option>
                        {modalityOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">
                      Offering University
                    </label>
                    <div className="relative">
                      <select
                        value={selectedUniversity}
                        onChange={(event) =>
                          setSelectedUniversity(event.target.value)
                        }
                        className="h-10 w-full appearance-none rounded-xl border border-border/70 bg-background/90 px-3 pr-9 text-sm shadow-sm outline-none ring-primary/25 transition focus:ring"
                      >
                        <option value={ALL_FILTER_VALUE}>
                          All universities
                        </option>
                        {universityOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground">
                      Languages
                    </label>
                    <div className="relative">
                      <select
                        value={selectedLanguage}
                        onChange={(event) =>
                          setSelectedLanguage(event.target.value)
                        }
                        className="h-10 w-full appearance-none rounded-xl border border-border/70 bg-background/90 px-3 pr-9 text-sm shadow-sm outline-none ring-primary/25 transition focus:ring"
                      >
                        <option value={ALL_FILTER_VALUE}>All languages</option>
                        {languageOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/60 bg-background/70 px-4 py-3">
                  <p className="text-sm text-muted-foreground">
                    {hasActiveFilters
                      ? `${activeFilterCount} filter(s) active`
                      : "No active filters"}
                  </p>
                  <p className="text-xs text-muted-foreground/90">
                    Results update instantly as selections change.
                  </p>
                </div>
              </div>
            </div>
            {audioStatus && (
              <p
                className="mt-3 text-sm text-muted-foreground"
                role="status"
                aria-live="polite"
              >
                {audioStatus}
              </p>
            )}
          </div>
        </section>

        {/* Results */}
        <section className="bg-muted py-16 px-6 min-h-64">
          <div className="max-w-7xl mx-auto">
            {/* Search Results */}
            {hasSearchResults && hasFilteredResults && (
              <div>
                <p
                  className="text-muted-foreground text-sm tracking-[0.3em] uppercase mb-8"
                  role="status"
                  aria-live="polite"
                >
                  {hasActiveFilters
                    ? `${filteredResults.length} of ${searchResults.length} results match filters`
                    : `${searchResults.length} results found`}
                </p>
                <div className="grid md:grid-cols-2 gap-4">
                  {filteredResults.map((r) => {
                    const parsedMetadata =
                      parsedMetadataByResultId.get(r.document.id) ??
                      EMPTY_PARSED_CUSTOM_METADATA;
                    const primaryType = parsedMetadata.type[0];
                    const primaryModality = parsedMetadata.modality[0];
                    const primaryUniversity =
                      parsedMetadata.offeringUniversity[0];
                    const transcriptChunks = buildGuidedNarrationChunks(
                      buildNarrationChunks(r),
                    );
                    const isCurrentResultAudio =
                      playingResultId === r.document.id;
                    const highlightedChunkIndex = isCurrentResultAudio
                      ? activeChunkIndex
                      : -1;
                    return (
                      <div
                        key={r.document.id}
                        className="group rounded-lg border border-border bg-card p-6 space-y-3 hover:border-primary transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/course-discovery/${r.document.id}`}
                            className="font-medium text-foreground leading-snug group-hover:text-primary transition-colors"
                          >
                            {r.document.title}
                          </Link>
                          <div className="flex shrink-0 gap-1 items-center">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleChatClick(r)}
                              title="Chat about this result"
                              className="h-8 w-8 p-0 hover:bg-muted"
                            >
                              <Bot className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleSimplify(r)}
                              title="Simplify this result's language"
                              aria-label={`Open simplified explanation for ${r.document.title}`}
                              className="h-8 w-8 p-0 hover:bg-muted"
                            >
                              <Sparkles className="h-4 w-4" />
                            </Button>
                            <Popover
                              open={controlOpenId === r.document.id}
                              onOpenChange={(open) =>
                                setControlOpenId(open ? r.document.id : null)
                              }
                            >
                              <PopoverTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-haspopup="menu"
                                  aria-expanded={
                                    controlOpenId === r.document.id
                                  }
                                  aria-label={`Audio controls for ${r.document.title}`}
                                  className="h-8 px-2 hover:bg-muted"
                                  disabled={
                                    audioLoadingResultId !== null &&
                                    audioLoadingResultId !== r.document.id
                                  }
                                >
                                  {audioLoadingResultId === r.document.id ? (
                                    <Spinner className="size-4" />
                                  ) : playingResultId === r.document.id ? (
                                    <Square className="h-4 w-4" />
                                  ) : (
                                    <Play className="h-4 w-4" />
                                  )}
                                  <span className="ml-1 text-xs font-medium hidden sm:inline">
                                    Audio
                                  </span>
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent
                                side="top"
                                align="end"
                                className="w-[24rem] space-y-3"
                              >
                                <div className="flex items-center justify-between text-xs text-muted-foreground">
                                  <span>Audio controls</span>
                                  <span className="font-mono">
                                    {volume}% {isMuted ? "(muted)" : ""}
                                  </span>
                                </div>

                                <div className="rounded-md border border-border/70 p-2 space-y-2">
                                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                                    <span>Playback speed</span>
                                    <span className="font-mono">
                                      {formatPlaybackSpeed(playbackSpeed)}
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-3 gap-2">
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      onClick={() => adjustPlaybackSpeed(-1)}
                                      disabled={!canDecreaseSpeed}
                                      aria-label="Decrease playback speed"
                                      className="justify-center"
                                    >
                                      <Minus className="h-4 w-4" />
                                      <span className="sr-only">Slower</span>
                                    </Button>
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      disabled
                                      aria-label={`Playback speed is ${formatPlaybackSpeed(playbackSpeed)}`}
                                      className="justify-center font-mono text-xs"
                                    >
                                      {formatPlaybackSpeed(playbackSpeed)}
                                    </Button>
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      onClick={() => adjustPlaybackSpeed(1)}
                                      disabled={!canIncreaseSpeed}
                                      aria-label="Increase playback speed"
                                      className="justify-center"
                                    >
                                      <Plus className="h-4 w-4" />
                                      <span className="sr-only">Faster</span>
                                    </Button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-3 gap-2">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handlePlayExplain(r)}
                                    aria-label={`Play or resume ${r.document.title}`}
                                    title={`Play or resume ${r.document.title}`}
                                    className="justify-center"
                                  >
                                    <Play className="h-4 w-4" />
                                    <span className="sr-only">Play</span>
                                  </Button>
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handlePause(r)}
                                    aria-label={`Pause ${r.document.title}`}
                                    title={`Pause ${r.document.title}`}
                                    className="justify-center"
                                  >
                                    <Pause className="h-4 w-4" />
                                    <span className="sr-only">Pause</span>
                                  </Button>
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handleRestart(r)}
                                    aria-label={`Restart audio for ${r.document.title}`}
                                    title={`Restart audio for ${r.document.title}`}
                                    className="justify-center"
                                  >
                                    <RotateCcw className="h-4 w-4" />
                                    <span className="sr-only">Restart</span>
                                  </Button>
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => adjustVolume(10)}
                                    aria-label="Volume up"
                                    title="Volume up"
                                    className="justify-center"
                                  >
                                    <Volume2 className="h-4 w-4" />
                                    <span className="sr-only">Volume up</span>
                                  </Button>
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => adjustVolume(-10)}
                                    aria-label="Volume down"
                                    title="Volume down"
                                    className="justify-center"
                                  >
                                    <Volume1 className="h-4 w-4" />
                                    <span className="sr-only">Volume down</span>
                                  </Button>
                                  <Button
                                    variant={
                                      isMuted ? "destructive" : "secondary"
                                    }
                                    size="sm"
                                    onClick={() => setIsMuted((prev) => !prev)}
                                    aria-label={
                                      isMuted ? "Unmute audio" : "Mute audio"
                                    }
                                    title={
                                      isMuted ? "Unmute audio" : "Mute audio"
                                    }
                                    className="justify-center"
                                  >
                                    <VolumeX className="h-4 w-4" />
                                    <span className="sr-only">Toggle mute</span>
                                  </Button>
                                </div>

                                <div className="space-y-1.5">
                                  <p className="text-xs text-muted-foreground">
                                    Read-along transcript
                                  </p>
                                  <div className="max-h-44 overflow-y-auto rounded-md border border-border/70 bg-muted/30 p-2 text-sm leading-relaxed space-y-1">
                                    {transcriptChunks.map((chunk, index) => (
                                      <p
                                        key={`${r.document.id}-chunk-${index}`}
                                        className={cn(
                                          "rounded-sm px-1 py-0.5 transition-colors",
                                          highlightedChunkIndex === index
                                            ? "bg-primary/15 text-foreground underline decoration-primary decoration-2 underline-offset-4"
                                            : "text-foreground/80",
                                        )}
                                      >
                                        {chunk}
                                      </p>
                                    ))}
                                  </div>
                                  <p className="text-[11px] text-muted-foreground">
                                    {isCurrentResultAudio && isAudioPlaying
                                      ? "The highlighted section is currently being read aloud."
                                      : isCurrentResultAudio
                                        ? "Playback is paused. Press play to continue read-along."
                                        : "Start playback to follow this transcript."}
                                  </p>
                                </div>
                              </PopoverContent>
                            </Popover>
                            <Badge variant="secondary" className="text-[10px]">
                              {r.score.toFixed(3)}
                            </Badge>
                            {r.rerankerScore != null && (
                              <Badge variant="outline" className="text-[10px]">
                                RR: {r.rerankerScore.toFixed(3)}
                              </Badge>
                            )}
                          </div>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                          {r.document.description}
                        </p>
                        <div className="flex flex-wrap gap-1 pt-1">
                          <Badge variant="outline" className="text-[10px]">
                            {r.document.topicDomain}
                          </Badge>
                          <Badge variant="outline" className="text-[10px]">
                            {r.document.contentLanguage}
                          </Badge>
                          <Badge variant="outline" className="text-[10px]">
                            {r.document.geographicScope}
                          </Badge>
                          <Badge variant="outline" className="text-[10px]">
                            {r.document.contextualScope}
                          </Badge>
                          {primaryType && (
                            <Badge variant="secondary" className="text-[10px]">
                              {primaryType}
                            </Badge>
                          )}
                          {primaryModality && (
                            <Badge variant="secondary" className="text-[10px]">
                              {primaryModality}
                            </Badge>
                          )}
                          {primaryUniversity && (
                            <Badge variant="secondary" className="text-[10px]">
                              {primaryUniversity}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-1 pt-1 text-xs text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                          <Link
                            href={`/course-discovery/${r.document.id}`}
                            className="inline-flex items-center gap-1"
                          >
                            View details <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Filtered empty state */}
            {!loading && hasSearchResults && !hasFilteredResults && (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <Search className="h-10 w-10 mb-4 text-muted-foreground/30" />
                <p className="text-muted-foreground text-sm">
                  No courses match the selected filters.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={resetFilters}
                >
                  Clear filters
                </Button>
              </div>
            )}

            {/* Empty state */}
            {!loading && !hasSearchResults && (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <Search className="h-10 w-10 mb-4 text-muted-foreground/30" />
                <p className="text-muted-foreground text-sm">
                  Search for subjects across the curriculum.
                </p>
              </div>
            )}
          </div>
        </section>
      </main>

      <RagChatDialog
        open={chatOpen}
        onOpenChange={setChatOpen}
        result={selectedResult}
        assistantProfile={{
          label: selectedAvatar?.label ?? "Assistant",
          initials: selectedAvatar?.initials ?? "AI",
        }}
      />

      <Dialog open={simplifyOpen} onOpenChange={handleSimplifyOpenChange}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Lexical simplification</DialogTitle>
            <DialogDescription>
              Rewritten with simpler vocabulary while keeping the meaning
              intact.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {simplifyResult && (
              <div
                className="rounded-md bg-muted/70 p-3 text-sm text-muted-foreground"
                aria-live="polite"
              >
                <p className="font-medium text-foreground">
                  {simplifyResult.document.title}
                </p>
                <p>{simplifyResult.document.description}</p>
              </div>
            )}
            <div
              className="rounded-md border p-3 bg-background"
              aria-live="polite"
              aria-busy={simplifyLoading}
            >
              {simplifyLoading && (
                <div className="flex items-center gap-2 text-sm">
                  <Spinner className="size-4" />
                  <span>Generating a simpler explanation…</span>
                </div>
              )}
              {!simplifyLoading && simplifyError && (
                <p className="text-sm text-destructive" role="alert">
                  {simplifyError}
                </p>
              )}
              {!simplifyLoading && !simplifyError && simplifiedText && (
                <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                  {simplifiedText}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Popover
                open={simplifyControlOpen}
                onOpenChange={setSimplifyControlOpen}
              >
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    aria-haspopup="menu"
                    aria-expanded={simplifyControlOpen}
                    aria-label="Audio controls for simplified explanation"
                    disabled={
                      !simplifiedAudioResult || simplifiedIsBusyWithAnother
                    }
                  >
                    {simplifiedIsLoading ? (
                      <Spinner className="size-4" />
                    ) : simplifiedIsPlaying ? (
                      <Square className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    <span className="ml-1.5">Audio</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  side="top"
                  align="start"
                  className="w-[24rem] space-y-3"
                >
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Audio controls</span>
                    <span className="font-mono">
                      {volume}% {isMuted ? "(muted)" : ""}
                    </span>
                  </div>

                  <div className="rounded-md border border-border/70 p-2 space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Playback speed</span>
                      <span className="font-mono">
                        {formatPlaybackSpeed(playbackSpeed)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => adjustPlaybackSpeed(-1)}
                        disabled={!canDecreaseSpeed}
                        aria-label="Decrease playback speed"
                        className="justify-center"
                      >
                        <Minus className="h-4 w-4" />
                        <span className="sr-only">Slower</span>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled
                        aria-label={`Playback speed is ${formatPlaybackSpeed(playbackSpeed)}`}
                        className="justify-center font-mono text-xs"
                      >
                        {formatPlaybackSpeed(playbackSpeed)}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => adjustPlaybackSpeed(1)}
                        disabled={!canIncreaseSpeed}
                        aria-label="Increase playback speed"
                        className="justify-center"
                      >
                        <Plus className="h-4 w-4" />
                        <span className="sr-only">Faster</span>
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (!simplifiedAudioResult) return;
                        void handlePlayExplain(
                          simplifiedAudioResult,
                          simplifiedNarrationChunks,
                        );
                      }}
                      aria-label="Play or resume simplified explanation"
                      className="justify-center"
                      disabled={!simplifiedAudioResult}
                    >
                      <Play className="h-4 w-4" />
                      <span className="sr-only">Play</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (!simplifiedAudioResult) return;
                        handlePause(simplifiedAudioResult);
                      }}
                      disabled={!simplifiedAudioResult}
                      aria-label="Pause simplified explanation"
                      className="justify-center"
                    >
                      <Pause className="h-4 w-4" />
                      <span className="sr-only">Pause</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (!simplifiedAudioResult) return;
                        void handleRestart(
                          simplifiedAudioResult,
                          simplifiedNarrationChunks,
                        );
                      }}
                      aria-label="Restart simplified explanation"
                      className="justify-center"
                      disabled={!simplifiedAudioResult}
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span className="sr-only">Restart</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => adjustVolume(10)}
                      aria-label="Volume up"
                      title="Volume up"
                      className="justify-center"
                    >
                      <Volume2 className="h-4 w-4" />
                      <span className="sr-only">Volume up</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => adjustVolume(-10)}
                      aria-label="Volume down"
                      title="Volume down"
                      className="justify-center"
                    >
                      <Volume1 className="h-4 w-4" />
                      <span className="sr-only">Volume down</span>
                    </Button>
                    <Button
                      variant={isMuted ? "destructive" : "secondary"}
                      size="sm"
                      onClick={() => setIsMuted((prev) => !prev)}
                      aria-label={isMuted ? "Unmute audio" : "Mute audio"}
                      title={isMuted ? "Unmute audio" : "Mute audio"}
                      className="justify-center"
                    >
                      <VolumeX className="h-4 w-4" />
                      <span className="sr-only">Toggle mute</span>
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground">
                      Read-along transcript (Simplified explanation)
                    </p>
                    <div className="max-h-44 overflow-y-auto rounded-md border border-border/70 bg-muted/30 p-2 text-sm leading-relaxed space-y-1">
                      {simplifiedGuidedNarrationChunks.length > 0 ? (
                        simplifiedGuidedNarrationChunks.map((chunk, index) => (
                          <p
                            key={`simplified-${index}`}
                            className={cn(
                              "rounded-sm px-1 py-0.5 transition-colors",
                              simplifiedHighlightedChunkIndex === index
                                ? "bg-primary/15 text-foreground underline decoration-primary decoration-2 underline-offset-4"
                                : "text-foreground/80",
                            )}
                          >
                            {chunk}
                          </p>
                        ))
                      ) : (
                        <p className="text-foreground/70">
                          Generate a simplification to enable transcript
                          read-along.
                        </p>
                      )}
                    </div>
                    <p
                      className="text-[11px] text-muted-foreground"
                      role="status"
                    >
                      {simplifiedAudioResult &&
                      activeResultRef.current?.document.id ===
                        simplifiedAudioResult.document.id &&
                      isAudioPlaying
                        ? "The highlighted section of the simplified explanation is currently being read aloud."
                        : simplifiedAudioResult &&
                            activeResultRef.current?.document.id ===
                              simplifiedAudioResult.document.id
                          ? "Playback is paused for the simplified explanation. Press play to continue read-along."
                          : simplifiedGuidedNarrationChunks.length > 0
                            ? "Start playback to follow the simplified transcript."
                            : "Generate a simplification, then use audio controls to listen."}
                    </p>
                  </div>
                </PopoverContent>
              </Popover>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  simplifyResult && simplifyTextFor(simplifyResult)
                }
                disabled={!simplifyResult || simplifyLoading}
                aria-label="Regenerate simplified explanation"
              >
                Regenerate
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Footer />
    </>
  );
}
