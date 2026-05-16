"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Bot,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  MapPin,
  Globe,
  BookOpen,
  Calendar,
  Users,
  Mail,
  ExternalLink,
  Clock,
  GraduationCap,
  Monitor,
  Tag,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { RagChatDialog } from "@/components/rag-chat-dialog";
import { useVisitorTracking } from "@/hooks/use-visitor-tracking";
import {
  buildCourseTtsNarrationChunks,
  splitNarrationTextIntoChunks,
} from "@/lib/courseTtsNarration";
import { cn } from "@/lib/utils";

interface CustomField {
  name: string;
  value: string | string[];
}

interface CourseDocument {
  id: string;
  title: string;
  description: string;
  topicDomain: string;
  contentLanguage: string;
  geographicScope: string;
  contextualScope: string;
  blobUrl?: string;
}

interface BlobData {
  customMetaDataField?: CustomField[];
  [key: string]: unknown;
}

interface SearchDoc {
  document: {
    id: string;
    title: string;
    description: string;
    topicDomain: string;
    contentLanguage: string;
    geographicScope: string;
    contextualScope: string;
  };
  score: number;
  rerankerScore?: number;
}

type VoiceKey = "jenny" | "aria" | "guy" | "davis";

const VOICE_OPTIONS: { key: VoiceKey; label: string; voiceName: string }[] = [
  { key: "jenny", label: "Jenny (Default)", voiceName: "en-US-JennyNeural" },
  { key: "aria", label: "Aria", voiceName: "en-US-AriaNeural" },
  { key: "guy", label: "Guy", voiceName: "en-US-GuyNeural" },
  { key: "davis", label: "Davis", voiceName: "en-US-DavisNeural" },
];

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

function isSimplifiedSourceId(sourceId: string | null | undefined): boolean {
  return Boolean(sourceId && sourceId.includes(":simplified:"));
}

function buildSectionNarrationChunks(
  sections: Array<string | null | undefined>,
): string[] {
  return sections
    .filter((section): section is string => Boolean(section?.trim()))
    .map(withTerminalPunctuation)
    .flatMap((section) => splitNarrationTextIntoChunks(section));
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

function getFieldValue(fields: CustomField[], name: string): string | null {
  const field = fields.find((f) => f.name === name);
  if (!field) return null;
  return Array.isArray(field.value) ? field.value.join(", ") : field.value;
}

function getFieldArray(fields: CustomField[], name: string): string[] {
  const field = fields.find((f) => f.name === name);
  if (!field) return [];
  return Array.isArray(field.value) ? field.value : [field.value];
}

export default function CourseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [doc, setDoc] = useState<CourseDocument | null>(null);
  const [blobData, setBlobData] = useState<BlobData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [selectedResult, setSelectedResult] = useState<SearchDoc | null>(null);
  const [playingSourceId, setPlayingSourceId] = useState<string | null>(null);
  const [audioLoadingSourceId, setAudioLoadingSourceId] = useState<
    string | null
  >(null);
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);
  const [activeSourceLabel, setActiveSourceLabel] = useState("Course overview");
  const [activeTranscriptChunks, setActiveTranscriptChunks] = useState<
    string[]
  >([]);
  const [audioStatus, setAudioStatus] = useState("");
  const [volume, setVolume] = useState(70);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [activeChunkIndex, setActiveChunkIndex] = useState(-1);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [controlOpen, setControlOpen] = useState(false);
  const [simplifyOpen, setSimplifyOpen] = useState(false);
  const [simplifyControlOpen, setSimplifyControlOpen] = useState(false);
  const [simplifyResult, setSimplifyResult] = useState<SearchDoc | null>(null);
  const [simplifiedText, setSimplifiedText] = useState("");
  const [simplifyLoading, setSimplifyLoading] = useState(false);
  const [simplifyError, setSimplifyError] = useState("");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playbackTokenRef = useRef(0);
  const playbackSpeedRef = useRef<PlaybackSpeed>(1);
  const activeResultRef = useRef<SearchDoc | null>(null);
  const activeSourceIdRef = useRef<string | null>(null);
  const activeSourceLabelRef = useRef("Course overview");
  const chunkQueueRef = useRef<string[]>([]);
  const activeChunkIndexRef = useRef(-1);
  const chunkAudioUrlCacheRef = useRef<Map<number, string>>(new Map());
  const chunkAudioFetchesRef = useRef<Map<number, Promise<string>>>(new Map());
  const playChunkAtIndexRef = useRef<
    | ((
        index: number,
        token: number,
        result: SearchDoc,
        sourceId: string,
        sourceLabel: string,
      ) => Promise<void>)
    | null
  >(null);

  const [voice] = useState<VoiceKey>("jenny");
  const selectedVoice = VOICE_OPTIONS.find((option) => option.key === voice);

  useVisitorTracking();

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
    activeSourceIdRef.current = null;
    chunkQueueRef.current = [];
    activeChunkIndexRef.current = -1;
    setActiveSourceId(null);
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

    setAudioLoadingSourceId(null);
    setPlayingSourceId(null);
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
    sourceId: string,
    sourceLabel: string,
  ) {
    const audio = audioRef.current;
    const chunks = chunkQueueRef.current;

    if (!audio || token !== playbackTokenRef.current) return;
    if (index < 0 || index >= chunks.length) return;

    setAudioLoadingSourceId(sourceId);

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
      activeSourceIdRef.current = sourceId;
      activeSourceLabelRef.current = sourceLabel;
      activeChunkIndexRef.current = index;
      setActiveChunkIndex(index);
      setActiveSourceId(sourceId);
      setActiveSourceLabel(sourceLabel);
      setPlayingSourceId(sourceId);
      setAudioLoadingSourceId(null);

      await audio.play();

      setAudioStatus(
        `Playing section ${index + 1} of ${chunks.length} for ${sourceLabel}.`,
      );

      void prefetchChunk(result, index + 1, token);
    } catch (error) {
      if (isSupersededPlaybackError(error)) return;

      setAudioLoadingSourceId(null);
      setPlayingSourceId(null);
      setIsAudioPlaying(false);
      activeSourceIdRef.current = null;
      activeChunkIndexRef.current = -1;
      setActiveSourceId(null);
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
      const currentSourceId = activeSourceIdRef.current;
      const currentSourceLabel = activeSourceLabelRef.current;
      const chunks = chunkQueueRef.current;
      const nextIndex = activeChunkIndexRef.current + 1;

      if (!currentResult || !currentSourceId || !chunks.length) {
        clearChunkPlaybackRefs();
        setPlayingSourceId(null);
        setAudioLoadingSourceId(null);
        setAudioStatus("Audio explanation finished.");
        return;
      }

      if (nextIndex >= chunks.length) {
        chunkAudioFetches.clear();
        revokeChunkAudioUrls();
        clearChunkPlaybackRefs();
        setPlayingSourceId(null);
        setAudioLoadingSourceId(null);
        setAudioStatus("Audio explanation finished.");
        return;
      }

      const playChunk = playChunkAtIndexRef.current;
      if (!playChunk) return;

      void playChunk(
        nextIndex,
        playbackTokenRef.current,
        currentResult,
        currentSourceId,
        currentSourceLabel,
      );
    }

    function handleError() {
      chunkAudioFetches.clear();
      revokeChunkAudioUrls();
      clearChunkPlaybackRefs();
      setPlayingSourceId(null);
      setAudioLoadingSourceId(null);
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
    if (!id) return;

    setLoading(true);
    setNotFound(false);
    setDoc(null);
    setBlobData(null);
    setChatOpen(false);
    setSelectedResult(null);
    setControlOpen(false);
    setSimplifyOpen(false);
    setSimplifyControlOpen(false);
    setSimplifyResult(null);
    setSimplifiedText("");
    setSimplifyError("");
    setSimplifyLoading(false);
    setAudioStatus("");
    setActiveSourceId(null);
    setActiveSourceLabel("Course overview");
    setActiveTranscriptChunks([]);

    playbackTokenRef.current += 1;
    chunkAudioFetchesRef.current.clear();
    for (const url of chunkAudioUrlCacheRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    chunkAudioUrlCacheRef.current.clear();
    activeResultRef.current = null;
    activeSourceIdRef.current = null;
    activeSourceLabelRef.current = "Course overview";
    chunkQueueRef.current = [];
    activeChunkIndexRef.current = -1;
    setActiveChunkIndex(-1);

    const activeAudio = audioRef.current;
    if (activeAudio) {
      activeAudio.pause();
      activeAudio.currentTime = 0;
      activeAudio.removeAttribute("src");
      activeAudio.load();
    }

    setAudioLoadingSourceId(null);
    setPlayingSourceId(null);
    setIsAudioPlaying(false);

    fetch(`/api/courses/${id}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          setDoc(data.document);
          setBlobData(data.blobData);
        } else {
          setNotFound(true);
        }
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [id]);

  function handleChatClick(result: SearchDoc) {
    setSelectedResult(result);
    setChatOpen(true);
  }

  function buildSimplifyPayload(result: SearchDoc): string {
    return `${result.document.title}\n\n${result.document.description}`;
  }

  async function simplifyTextFor(result: SearchDoc) {
    if (isSimplifiedSourceId(activeSourceIdRef.current)) {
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

      if (isSimplifiedSourceId(activeSourceIdRef.current)) {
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

  async function handlePlayNarrationSource(
    result: SearchDoc,
    sourceId: string,
    sourceLabel: string,
    narrationChunks: string[],
  ) {
    const audio = audioRef.current;
    if (!audio) return;

    const isCurrentSource = activeSourceIdRef.current === sourceId;

    if (isCurrentSource && chunkQueueRef.current.length > 0) {
      if (audio.paused) {
        try {
          audio.playbackRate = playbackSpeedRef.current;
          await audio.play();

          const section = activeChunkIndexRef.current + 1;
          const totalSections = chunkQueueRef.current.length;

          setAudioStatus(
            `Resuming section ${section} of ${totalSections} for ${sourceLabel}.`,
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
    activeSourceIdRef.current = sourceId;
    activeSourceLabelRef.current = sourceLabel;

    setActiveSourceId(sourceId);
    setActiveSourceLabel(sourceLabel);
    setActiveTranscriptChunks(guidedNarrationChunks);

    const playbackToken = playbackTokenRef.current;
    const narrationSentenceCount = narrationChunks.length;

    setAudioLoadingSourceId(sourceId);
    setAudioStatus(
      `Loading ${narrationSentenceCount} narration sections for ${sourceLabel} with start and end alerts.`,
    );

    await playChunkAtIndex(0, playbackToken, result, sourceId, sourceLabel);
  }

  function handlePauseSource(sourceId: string, sourceLabel: string) {
    const audio = audioRef.current;
    const currentSourceId = activeSourceIdRef.current;
    const currentSourceLabel = activeSourceLabelRef.current;

    if (!audio) return;

    if (!currentSourceId) {
      setAudioStatus(`No active audio to pause for ${sourceLabel}.`);
      return;
    }

    if (audio.paused) {
      setAudioStatus(
        `Audio is already paused for ${currentSourceLabel ?? sourceLabel}.`,
      );
      return;
    }

    audio.pause();

    const section = activeChunkIndexRef.current + 1;
    const totalSections = chunkQueueRef.current.length;
    const labelForStatus = currentSourceLabel ?? sourceLabel;

    if (section > 0 && totalSections > 0) {
      setAudioStatus(
        `Paused section ${section} of ${totalSections} for ${labelForStatus}.`,
      );
      return;
    }

    setAudioStatus(`Paused audio for ${labelForStatus}.`);
  }

  async function handleRestartSource(
    result: SearchDoc,
    sourceId: string,
    sourceLabel: string,
    narrationChunks: string[],
  ) {
    if (!narrationChunks.length) {
      setAudioStatus("No readable text is available for this result.");
      return;
    }

    const guidedNarrationChunks = buildGuidedNarrationChunks(narrationChunks);
    if (!guidedNarrationChunks.length) {
      setAudioStatus("No readable text is available for this result.");
      return;
    }

    const isSame = activeSourceIdRef.current === sourceId;

    cancelActiveChunkPlayback();
    chunkQueueRef.current = guidedNarrationChunks;
    activeResultRef.current = result;
    activeSourceIdRef.current = sourceId;
    activeSourceLabelRef.current = sourceLabel;

    setActiveSourceId(sourceId);
    setActiveSourceLabel(sourceLabel);
    setActiveTranscriptChunks(guidedNarrationChunks);

    const playbackToken = playbackTokenRef.current;
    const narrationSentenceCount = narrationChunks.length;

    setAudioLoadingSourceId(sourceId);
    setAudioStatus(
      `Restarting with ${narrationSentenceCount} narration sections for ${sourceLabel} plus start and end alerts.`,
    );

    await playChunkAtIndex(0, playbackToken, result, sourceId, sourceLabel);

    if (!isSame) {
      setControlOpen(true);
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

  const customFields = blobData?.customMetaDataField ?? [];
  const infoLink = getFieldValue(customFields, "Information Link");
  const email = getFieldValue(customFields, "Email of course responsible");
  const offeringUniversity = getFieldValue(customFields, "Offering University");
  const teacher = getFieldValue(customFields, "Teacher / Organizer");
  const type = getFieldValue(customFields, "Type");
  const modality = getFieldValue(customFields, "Modality");
  const schedule = getFieldValue(customFields, "Schedule Information");
  const seats = getFieldValue(customFields, "Available Seats");
  const deadline = getFieldValue(customFields, "Registration Deadline");
  const languages = getFieldArray(customFields, "Languages");

  const assistiveResult: SearchDoc | null = doc
    ? {
        document: {
          id: doc.id,
          title: doc.title,
          description: doc.description,
          topicDomain: doc.topicDomain,
          contentLanguage: doc.contentLanguage,
          geographicScope: doc.geographicScope,
          contextualScope: doc.contextualScope,
        },
        score: 1,
      }
    : null;

  const overviewNarrationChunks = assistiveResult
    ? buildNarrationChunks(assistiveResult)
    : [];
  const overviewGuidedNarrationChunks = buildGuidedNarrationChunks(
    overviewNarrationChunks,
  );

  const overviewSourceId = assistiveResult
    ? `${assistiveResult.document.id}:overview`
    : null;

  const simplifiedTextForAudio = simplifiedText.trim();
  const simplifiedNarrationChunks = simplifiedTextForAudio
    ? buildSectionNarrationChunks([simplifiedTextForAudio])
    : [];
  const simplifiedGuidedNarrationChunks = buildGuidedNarrationChunks(
    simplifiedNarrationChunks,
  );
  const simplifiedSourceId =
    simplifyResult && simplifiedGuidedNarrationChunks.length > 0
      ? `${simplifyResult.document.id}:simplified:${hashText(simplifiedTextForAudio)}`
      : null;
  const simplifiedIsLoading =
    simplifiedSourceId !== null && audioLoadingSourceId === simplifiedSourceId;
  const simplifiedIsPlaying =
    simplifiedSourceId !== null && playingSourceId === simplifiedSourceId;
  const simplifiedIsBusyWithAnother =
    simplifiedSourceId !== null &&
    audioLoadingSourceId !== null &&
    audioLoadingSourceId !== simplifiedSourceId;
  const simplifiedHighlightedChunkIndex =
    simplifiedSourceId !== null && activeSourceId === simplifiedSourceId
      ? activeChunkIndex
      : -1;

  const displayedTranscriptChunks =
    activeTranscriptChunks.length > 0
      ? activeTranscriptChunks
      : overviewGuidedNarrationChunks;

  const highlightedChunkIndex = activeSourceId ? activeChunkIndex : -1;
  const canDecreaseSpeed = playbackSpeed > PLAYBACK_SPEEDS[0];
  const canIncreaseSpeed =
    playbackSpeed < PLAYBACK_SPEEDS[PLAYBACK_SPEEDS.length - 1];

  return (
    <>
      <Header />
      <main id="main-content" tabIndex={-1} className="min-h-screen">
        {/* Hero */}
        <section className="relative bg-primary pt-40 pb-28 px-6 overflow-hidden">
          <div className="absolute inset-0 bg-primary/90" />
          <div className="relative z-10 max-w-7xl mx-auto">
            <Link
              href="/course-discovery"
              className="inline-flex items-center gap-2 text-primary-foreground/70 hover:text-primary-foreground text-sm tracking-wide transition-colors mb-8"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Course Discovery
            </Link>

            {!loading && !notFound && doc && (
              <>
                <p className="text-primary-foreground/70 text-sm tracking-[0.3em] uppercase mb-4">
                  {doc.topicDomain}
                </p>
                <h1 className="text-4xl md:text-5xl lg:text-6xl font-light text-primary-foreground leading-[1.1] tracking-tight max-w-4xl">
                  {doc.title}
                </h1>

                {/* Quick-fact pills */}
                <div className="flex flex-wrap gap-3 mt-8">
                  {offeringUniversity && (
                    <span className="flex items-center gap-1.5 bg-primary-foreground/10 text-primary-foreground text-sm px-3 py-1.5 rounded-full">
                      <GraduationCap className="h-4 w-4 shrink-0" />
                      {offeringUniversity}
                    </span>
                  )}
                  {modality && (
                    <span className="flex items-center gap-1.5 bg-primary-foreground/10 text-primary-foreground text-sm px-3 py-1.5 rounded-full">
                      <Monitor className="h-4 w-4 shrink-0" />
                      {modality}
                    </span>
                  )}
                  {type && (
                    <span className="flex items-center gap-1.5 bg-primary-foreground/10 text-primary-foreground text-sm px-3 py-1.5 rounded-full">
                      <Tag className="h-4 w-4 shrink-0" />
                      {type}
                    </span>
                  )}
                  <span className="flex items-center gap-1.5 bg-primary-foreground/10 text-primary-foreground text-sm px-3 py-1.5 rounded-full">
                    <MapPin className="h-4 w-4 shrink-0" />
                    {doc.geographicScope}
                  </span>
                  <span className="flex items-center gap-1.5 bg-primary-foreground/10 text-primary-foreground text-sm px-3 py-1.5 rounded-full">
                    <BookOpen className="h-4 w-4 shrink-0" />
                    {doc.contextualScope}
                  </span>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Body */}
        <section className="bg-background py-16 px-6">
          <div className="max-w-7xl mx-auto">
            {loading && (
              <div className="flex items-center justify-center py-32">
                <Spinner className="size-8 text-muted-foreground" />
              </div>
            )}

            {notFound && !loading && (
              <div className="flex flex-col items-center justify-center py-32 text-center">
                <p className="text-muted-foreground text-lg mb-6">
                  Course not found.
                </p>
                <Button asChild variant="outline">
                  <Link href="/course-discovery">Back to Course Discovery</Link>
                </Button>
              </div>
            )}

            {!loading && !notFound && doc && (
              <div className="grid md:grid-cols-3 gap-16 md:gap-24">
                {/* ── Left column ─────────────────────────────────── */}
                <div className="md:col-span-2 space-y-12">
                  {/* Description */}
                  <div>
                    <p className="text-muted-foreground text-sm tracking-[0.3em] uppercase mb-4">
                      About this Course
                    </p>
                    <p className="text-lg leading-relaxed text-foreground">
                      {doc.description}
                    </p>

                    <div className="mt-6 flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          assistiveResult && handleChatClick(assistiveResult)
                        }
                        title="Chat about this course"
                        className="h-9"
                        disabled={!assistiveResult}
                      >
                        <Bot className="h-4 w-4 mr-1.5" />
                        Ask AI
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          assistiveResult && handleSimplify(assistiveResult)
                        }
                        title="Simplify this course language"
                        aria-label={
                          assistiveResult
                            ? `Open simplified explanation for ${assistiveResult.document.title}`
                            : "Open simplified explanation"
                        }
                        className="h-9"
                        disabled={!assistiveResult}
                      >
                        <Sparkles className="h-4 w-4 mr-1.5" />
                        Simplify
                      </Button>

                      <Popover open={controlOpen} onOpenChange={setControlOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            size="sm"
                            aria-haspopup="menu"
                            aria-expanded={controlOpen}
                            aria-label={
                              assistiveResult
                                ? `Audio controls for ${assistiveResult.document.title}`
                                : "Audio controls"
                            }
                            className="h-9"
                            disabled={
                              !assistiveResult ||
                              !overviewSourceId ||
                              (audioLoadingSourceId !== null &&
                                audioLoadingSourceId !== overviewSourceId)
                            }
                          >
                            {assistiveResult &&
                            overviewSourceId &&
                            audioLoadingSourceId === overviewSourceId ? (
                              <Spinner className="size-4 mr-1.5" />
                            ) : assistiveResult &&
                              overviewSourceId &&
                              playingSourceId === overviewSourceId ? (
                              <Square className="h-4 w-4 mr-1.5" />
                            ) : (
                              <Play className="h-4 w-4 mr-1.5" />
                            )}
                            Audio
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
                                if (!assistiveResult || !overviewSourceId)
                                  return;
                                void handlePlayNarrationSource(
                                  assistiveResult,
                                  overviewSourceId,
                                  "Course overview",
                                  overviewNarrationChunks,
                                );
                              }}
                              aria-label={
                                assistiveResult
                                  ? `Play or resume ${assistiveResult.document.title}`
                                  : "Play or resume audio"
                              }
                              className="justify-center"
                              disabled={!assistiveResult || !overviewSourceId}
                            >
                              <Play className="h-4 w-4" />
                              <span className="sr-only">Play</span>
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                if (!overviewSourceId) return;
                                handlePauseSource(
                                  overviewSourceId,
                                  "Course overview",
                                );
                              }}
                              disabled={!assistiveResult || !overviewSourceId}
                              aria-label={
                                assistiveResult
                                  ? `Pause ${assistiveResult.document.title}`
                                  : "Pause audio"
                              }
                              className="justify-center"
                            >
                              <Pause className="h-4 w-4" />
                              <span className="sr-only">Pause</span>
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                if (!assistiveResult || !overviewSourceId)
                                  return;
                                void handleRestartSource(
                                  assistiveResult,
                                  overviewSourceId,
                                  "Course overview",
                                  overviewNarrationChunks,
                                );
                              }}
                              aria-label={
                                assistiveResult
                                  ? `Restart audio for ${assistiveResult.document.title}`
                                  : "Restart audio"
                              }
                              className="justify-center"
                              disabled={!assistiveResult || !overviewSourceId}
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
                              aria-label={
                                isMuted ? "Unmute audio" : "Mute audio"
                              }
                              title={isMuted ? "Unmute audio" : "Mute audio"}
                              className="justify-center"
                            >
                              <VolumeX className="h-4 w-4" />
                              <span className="sr-only">Toggle mute</span>
                            </Button>
                          </div>

                          <div className="space-y-1.5">
                            <p className="text-xs text-muted-foreground">
                              Read-along transcript ({activeSourceLabel})
                            </p>
                            <div className="max-h-44 overflow-y-auto rounded-md border border-border/70 bg-muted/30 p-2 text-sm leading-relaxed space-y-1">
                              {displayedTranscriptChunks.map((chunk, index) => (
                                <p
                                  key={`detail-${index}`}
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
                            <p
                              className="text-[11px] text-muted-foreground"
                              role="status"
                            >
                              {activeSourceId && isAudioPlaying
                                ? `The highlighted section for ${activeSourceLabel} is currently being read aloud.`
                                : activeSourceId
                                  ? `Playback is paused for ${activeSourceLabel}. Press play to continue read-along.`
                                  : "Start playback to follow this transcript."}
                            </p>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>

                    {audioStatus && (
                      <p
                        className="mt-3 text-sm text-muted-foreground"
                        aria-live="polite"
                      >
                        {audioStatus}
                      </p>
                    )}
                  </div>

                  <Separator />

                  {/* Instructor & delivery */}
                  <div>
                    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-muted-foreground text-sm tracking-[0.3em] uppercase">
                        Instructor &amp; Delivery
                      </p>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      {teacher && (
                        <div className="rounded-lg border border-border bg-card p-4 flex items-start gap-3">
                          <Users className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                          <div>
                            <p className="text-xs text-muted-foreground mb-1">
                              Teacher / Organizer
                            </p>
                            <p className="text-sm font-medium text-foreground">
                              {teacher}
                            </p>
                          </div>
                        </div>
                      )}
                      {modality && (
                        <div className="rounded-lg border border-border bg-card p-4 flex items-start gap-3">
                          <Monitor className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                          <div>
                            <p className="text-xs text-muted-foreground mb-1">
                              Modality
                            </p>
                            <p className="text-sm font-medium text-foreground">
                              {modality}
                            </p>
                          </div>
                        </div>
                      )}
                      {type && (
                        <div className="rounded-lg border border-border bg-card p-4 flex items-start gap-3">
                          <Tag className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                          <div>
                            <p className="text-xs text-muted-foreground mb-1">
                              Type
                            </p>
                            <p className="text-sm font-medium text-foreground">
                              {type}
                            </p>
                          </div>
                        </div>
                      )}
                      {languages.length > 0 && (
                        <div className="rounded-lg border border-border bg-card p-4 flex items-start gap-3">
                          <Globe className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                          <div>
                            <p className="text-xs text-muted-foreground mb-1">
                              Languages
                            </p>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {languages.map((lang) => (
                                <Badge
                                  key={lang}
                                  variant="secondary"
                                  className="text-xs"
                                >
                                  {lang}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <Separator />

                  {/* Schedule */}
                  {schedule && (
                    <div>
                      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-muted-foreground text-sm tracking-[0.3em] uppercase">
                          Schedule
                        </p>
                      </div>
                      <div className="rounded-lg border border-border bg-card p-5 flex items-start gap-4">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
                          <Clock className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground leading-relaxed">
                            {schedule}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <Separator />

                  {/* Scope */}
                  <div>
                    <p className="text-muted-foreground text-sm tracking-[0.3em] uppercase mb-6">
                      Scope &amp; Classification
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="outline" className="py-1.5 px-3 text-sm">
                        <Globe className="h-3.5 w-3.5 mr-1.5 text-primary" />
                        {doc.geographicScope}
                      </Badge>
                      <Badge variant="outline" className="py-1.5 px-3 text-sm">
                        <BookOpen className="h-3.5 w-3.5 mr-1.5 text-primary" />
                        {doc.contextualScope}
                      </Badge>
                      <Badge
                        variant="secondary"
                        className="py-1.5 px-3 text-sm"
                      >
                        {doc.topicDomain}
                      </Badge>
                      {doc.contentLanguage && (
                        <Badge
                          variant="outline"
                          className="py-1.5 px-3 text-sm"
                        >
                          <MapPin className="h-3.5 w-3.5 mr-1.5 text-primary" />
                          {doc.contentLanguage}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                {/* ── Right sticky card ────────────────────────────── */}
                <div>
                  <div className="rounded-lg border border-border bg-muted p-6 space-y-5 sticky top-28">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-muted-foreground text-sm tracking-[0.3em] uppercase">
                        Register
                      </p>
                    </div>

                    {offeringUniversity && (
                      <div className="flex items-start gap-2 text-sm text-foreground">
                        <GraduationCap className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                        <span>{offeringUniversity}</span>
                      </div>
                    )}

                    {seats && (
                      <div className="flex items-center gap-2 text-sm text-foreground">
                        <Users className="h-4 w-4 text-primary shrink-0" />
                        <span>
                          <span className="font-semibold">{seats}</span> seats
                          available
                        </span>
                      </div>
                    )}

                    {deadline && (
                      <div className="flex items-center gap-2 text-sm text-foreground">
                        <Calendar className="h-4 w-4 text-primary shrink-0" />
                        <span>
                          Deadline:{" "}
                          <span className="font-semibold">{deadline}</span>
                        </span>
                      </div>
                    )}

                    {infoLink && (
                      <Button
                        asChild
                        className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                      >
                        <a
                          href={infoLink}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink className="h-4 w-4 mr-2" />
                          Course Information
                        </a>
                      </Button>
                    )}

                    {email && (
                      <a
                        href={`mailto:${email}`}
                        className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors break-all"
                      >
                        <Mail className="h-4 w-4 shrink-0" />
                        {email}
                      </a>
                    )}
                  </div>
                </div>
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
          label: "Student",
          initials: "ST",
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
                  <span>Generating a simpler explanation...</span>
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
                      !simplifiedSourceId || simplifiedIsBusyWithAnother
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
                        if (!simplifyResult || !simplifiedSourceId) return;
                        void handlePlayNarrationSource(
                          simplifyResult,
                          simplifiedSourceId,
                          "Simplified explanation",
                          simplifiedNarrationChunks,
                        );
                      }}
                      aria-label="Play or resume simplified explanation"
                      className="justify-center"
                      disabled={!simplifyResult || !simplifiedSourceId}
                    >
                      <Play className="h-4 w-4" />
                      <span className="sr-only">Play</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (!simplifiedSourceId) return;
                        handlePauseSource(
                          simplifiedSourceId,
                          "Simplified explanation",
                        );
                      }}
                      disabled={!simplifyResult || !simplifiedSourceId}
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
                        if (!simplifyResult || !simplifiedSourceId) return;
                        void handleRestartSource(
                          simplifyResult,
                          simplifiedSourceId,
                          "Simplified explanation",
                          simplifiedNarrationChunks,
                        );
                      }}
                      aria-label="Restart simplified explanation"
                      className="justify-center"
                      disabled={!simplifyResult || !simplifiedSourceId}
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
                      {simplifiedSourceId &&
                      activeSourceId === simplifiedSourceId &&
                      isAudioPlaying
                        ? "The highlighted section of the simplified explanation is currently being read aloud."
                        : simplifiedSourceId &&
                            activeSourceId === simplifiedSourceId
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
