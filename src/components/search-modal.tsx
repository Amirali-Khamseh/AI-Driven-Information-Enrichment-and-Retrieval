"use client";

import { useEffect, useRef, useState } from "react";
import {
  Search,
  Bot,
  Volume1,
  Volume2,
  VolumeX,
  Play,
  Pause,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { RagChatDialog } from "@/components/rag-chat-dialog";
import { cn } from "@/lib/utils";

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

interface SearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type AudioAction = "volume-up" | "volume-down" | "play-pause" | "stop";

export function SearchModal({ open, onOpenChange }: SearchModalProps) {
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [selectedResult, setSelectedResult] = useState<SearchDoc | null>(null);
  const [volume, setVolume] = useState(70);
  const [isMuted, setIsMuted] = useState(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [audioPanelOpen, setAudioPanelOpen] = useState(false);
  const [selectedMenuIndex, setSelectedMenuIndex] = useState(0);
  const audioPanelRef = useRef<HTMLDivElement>(null);
  const playButtonRef = useRef<HTMLButtonElement>(null);
  const audioActionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const AUDIO_ACTIONS = [
    { id: "volume-up", label: "Volume Up", icon: Volume2 },
    { id: "volume-down", label: "Volume Down", icon: Volume1 },
    {
      id: "play-pause",
      label: isAudioPlaying ? "Pause" : "Play",
      icon: isAudioPlaying ? Pause : Play,
    },
    { id: "stop", label: "Stop", icon: Pause },
  ] as const;

  useEffect(() => {
    if (!audioPanelOpen) return;
    audioActionRefs.current[selectedMenuIndex]?.focus();
  }, [audioPanelOpen, selectedMenuIndex]);

  function handleAudioPanelKeydown(e: React.KeyboardEvent) {
    if (!audioPanelOpen) return;

    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedMenuIndex((prev) =>
        prev === 0 ? AUDIO_ACTIONS.length - 1 : prev - 1,
      );
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedMenuIndex((prev) =>
        prev === AUDIO_ACTIONS.length - 1 ? 0 : prev + 1,
      );
    } else if (e.key.toLowerCase() === "n") {
      e.preventDefault();
      setSelectedMenuIndex((prev) =>
        prev === AUDIO_ACTIONS.length - 1 ? 0 : prev + 1,
      );
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleAudioAction(AUDIO_ACTIONS[selectedMenuIndex].id as AudioAction);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeAudioPanel();
    }
  }

  function handleAudioAction(option: AudioAction) {
    if (option === "volume-up") {
      setVolume((current) => Math.min(100, current + 10));
      setIsMuted(false);
    } else if (option === "volume-down") {
      setVolume((current) => {
        const next = Math.max(0, current - 10);
        setIsMuted(next === 0);
        return next;
      });
    } else if (option === "play-pause") {
      setIsAudioPlaying((current) => !current);
    } else if (option === "stop") {
      setIsAudioPlaying(false);
      setAudioPanelOpen(false);
    }
  }

  function handleClose(value: boolean) {
    if (!value) {
      setQuery("");
      setSearchResults([]);
      setAudioPanelOpen(false);
    }
    onOpenChange(value);
  }

  function openAudioPanel() {
    setAudioPanelOpen(true);
    setSelectedMenuIndex(0);
  }

  function closeAudioPanel() {
    setAudioPanelOpen(false);
    playButtonRef.current?.focus();
  }

  function handlePlayButton() {
    const next = !isAudioPlaying;
    setIsAudioPlaying(next);
    if (next) {
      openAudioPanel();
    } else {
      closeAudioPanel();
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setSearchResults([]);

    try {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(query)}&top=6`,
      );
      const data = await res.json();
      if (data.success) {
        setSearchResults(data.results);
      }
    } catch (err) {
      console.error("Request failed:", err);
    } finally {
      setLoading(false);
    }
  }

  function handleChatClick(result: SearchDoc) {
    setSelectedResult(result);
    setChatOpen(true);
  }

  const hasResults = searchResults.length > 0;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <DialogTitle>Search</DialogTitle>
              <DialogDescription>
                Search subjects and chat about any specific result.
              </DialogDescription>
            </div>

            {/* Audio Play Button + Expanded Controls */}
            <div className="relative" ref={audioPanelRef}>
              <Button
                variant="outline"
                size="sm"
                className={cn(
                  "gap-2",
                  isAudioPlaying && "w-28 justify-between",
                )}
                onClick={handlePlayButton}
                aria-label={isAudioPlaying ? "Pause audio" : "Play audio"}
                aria-haspopup="menu"
                aria-expanded={audioPanelOpen}
                ref={playButtonRef}
              >
                {isAudioPlaying ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                <span className="text-xs">
                  {isAudioPlaying ? "Playing" : "Play"}
                </span>
              </Button>

              {/* Audio Action Panel - appears above play button */}
              {audioPanelOpen && (
                <div
                  className="absolute bottom-full right-0 mb-2 w-56 bg-popover border rounded-lg shadow-lg z-50 p-2"
                  onKeyDown={handleAudioPanelKeydown}
                  role="menu"
                  aria-label="Audio controls"
                  tabIndex={-1}
                >
                  <div className="px-3 py-2 text-sm font-semibold text-foreground border-b mb-1">
                    Audio Controls
                  </div>

                  <div className="px-3 py-2 text-xs text-muted-foreground border-b mb-1">
                    Volume: {isMuted ? "Muted" : `${volume}%`} | N = next action
                  </div>

                  {AUDIO_ACTIONS.map((option, index) => {
                    const IconComponent = option.icon;
                    return (
                      <button
                        key={option.id}
                        ref={(el) => {
                          audioActionRefs.current[index] = el;
                        }}
                        onClick={() => {
                          handleAudioAction(option.id as AudioAction);
                        }}
                        onKeyDown={handleAudioPanelKeydown}
                        onMouseEnter={() => setSelectedMenuIndex(index)}
                        className={cn(
                          "w-full flex items-center gap-3 px-3 py-2 text-sm rounded-md cursor-pointer transition-colors",
                          selectedMenuIndex === index
                            ? "bg-primary text-primary-foreground"
                            : "text-foreground hover:bg-muted",
                        )}
                        role="menuitem"
                        tabIndex={selectedMenuIndex === index ? 0 : -1}
                      >
                        <IconComponent className="h-4 w-4 shrink-0" />
                        <span className="flex-1 text-left">{option.label}</span>
                      </button>
                    );
                  })}

                  <div className="px-3 py-2 text-xs text-muted-foreground border-t mt-1">
                    Use arrow keys + Enter, Esc to close
                  </div>
                </div>
              )}
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSearch} className="flex gap-2 px-6 pt-6 pb-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search subjects (e.g., machine learning, web development)..."
              className="pl-9"
              autoFocus
            />
          </div>
          <Button type="submit" disabled={loading || !query.trim()}>
            {loading ? <Spinner className="size-4" /> : "Search"}
          </Button>
        </form>

        <div className="flex-1 overflow-y-auto px-6 pt-4 pb-6">
          {/* Search Results */}
          {searchResults.length > 0 && (
            <div className="space-y-3">
              <p className="text-sm font-medium text-muted-foreground">
                {searchResults.length} results
              </p>
              {searchResults.map((r) => (
                <div
                  key={r.document.id}
                  className="rounded-lg border bg-card p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold leading-tight flex-1">
                      {r.document.title}
                    </h3>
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
                  <div className="flex flex-wrap gap-1">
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
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Empty state */}
          {!loading && !hasResults && (
            <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
              <Search className="h-10 w-10 mb-3 opacity-30" />
              <p className="text-sm">
                Search for subjects across the curriculum.
              </p>
            </div>
          )}

          {/* Loading state */}
          {loading && (
            <div className="flex items-center justify-center py-12">
              <Spinner className="size-6" />
            </div>
          )}
        </div>
      </DialogContent>

      <RagChatDialog
        open={chatOpen}
        onOpenChange={setChatOpen}
        result={selectedResult}
      />
    </Dialog>
  );
}
