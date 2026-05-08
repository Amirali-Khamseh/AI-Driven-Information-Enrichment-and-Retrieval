"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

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

interface Source {
  id: string;
  title: string;
  topicDomain: string;
  score: number;
  rerankerScore?: number;
}

interface Message {
  id: string;
  type: "user" | "assistant";
  content: string;
  sources?: Source[];
}

export interface RagChatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  result: SearchDoc | null;
  assistantProfile?: { label: string; initials: string };
}

export function RagChatDialog({
  open,
  onOpenChange,
  result,
  assistantProfile,
}: RagChatDialogProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (open && result && messages.length === 0) {
      // Initialize with context about the result
      const initialMessage: Message = {
        id: "init",
        type: "assistant",
        content: `I'm here to help you learn more about "${result.document.title}". Feel free to ask any questions about this topic or related subjects.`,
      };
      setMessages([initialMessage]);
    }
  }, [messages.length, open, result]);

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || !result) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      type: "user",
      content: input,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    try {
      const question = `Context: ${result.document.title} - ${result.document.description}\n\nUser question: ${input}`;

      const res = await fetch("/api/rag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });

      const data = await res.json();

      if (data.success) {
        const assistantMessage: Message = {
          id: (Date.now() + 1).toString(),
          type: "assistant",
          content: data.answer,
          sources: data.sources,
        };
        setMessages((prev) => [...prev, assistantMessage]);
      }
    } catch (err) {
      console.error("Chat request failed:", err);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        type: "assistant",
        content: "Sorry, I encountered an error. Please try again.",
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl h-[85vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b">
          <div className="flex items-start justify-between gap-2">
            <div>
              <DialogTitle>Chat</DialogTitle>
              <DialogDescription>
                Ask questions about this course and review cited sources.
              </DialogDescription>
              {assistantProfile && (
                <p className="text-xs text-muted-foreground mt-1">
                  Assistant: {assistantProfile.label} (
                  {assistantProfile.initials})
                </p>
              )}
              {result && (
                <p className="text-sm text-muted-foreground mt-1">
                  {result.document.title}
                </p>
              )}
            </div>
          </div>
        </DialogHeader>

        <div
          className="flex-1 overflow-y-auto px-6 py-4 space-y-4"
          role="log"
          aria-label="Chat messages"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${
                message.type === "user" ? "justify-end" : "justify-start"
              }`}
              aria-label={message.type === "user" ? "You" : "Assistant"}
            >
              <div
                className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                  message.type === "user"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                {message.sources && message.sources.length > 0 && (
                  <div className="mt-3 border-t border-current border-opacity-20 pt-2">
                    <p className="text-xs font-semibold">Sources:</p>
                    <ul className="mt-2 space-y-2" aria-label="Cited sources">
                      {message.sources.map((source, idx) => (
                        <li key={source.id}>
                          <Link
                            href={`/course-discovery/${encodeURIComponent(source.id)}`}
                            className="block rounded-md border border-border bg-background/80 px-2 py-1 text-xs text-foreground transition-colors hover:bg-accent/15 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <span className="font-semibold">[{idx + 1}]</span>{" "}
                            {source.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div
              className="flex justify-start"
              role="status"
              aria-live="polite"
            >
              <div className="bg-muted text-muted-foreground px-4 py-2 rounded-lg flex items-center gap-2">
                <Spinner className="size-4" aria-hidden="true" />
                <span className="sr-only">
                  Assistant is composing a response.
                </span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <form
          onSubmit={handleSendMessage}
          className="border-t px-6 py-4 flex gap-2"
        >
          <Input
            id="rag-chat-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question..."
            className="flex-1"
            disabled={loading}
            autoFocus
            aria-label="Ask a question about this course"
          />
          <Button
            type="submit"
            disabled={loading || !input.trim()}
            size="sm"
            className="px-4"
            aria-label="Send message"
          >
            {loading ? (
              <Spinner className="size-4" aria-hidden="true" />
            ) : (
              <Send className="size-4" aria-hidden="true" />
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
