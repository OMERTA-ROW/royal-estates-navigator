import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutGrid, Mic, MicOff, Paperclip, X, ShieldAlert } from "lucide-react";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent } from "@/components/ai-elements/message";
import { StacyMessageContent } from "@/components/StacyMessageContent";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { RoyaltyWordmark } from "@/components/CrownMark";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { sendStacyMessage } from "@/lib/stacy.functions";
import { STACY_MODELS, STACY_SUGGESTIONS, type StacyModelId } from "@/lib/dekalb";
import { toast } from "sonner";

interface LocalMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function StacyWorkspace({ sessionId }: { sessionId?: string }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [modelId, setModelId] = useState<StacyModelId>("openai/gpt-6-astra");
  const [inputText, setInputText] = useState("");
  const [attachment, setAttachment] = useState<{ name: string; text: string } | null>(null);
  const [optimisticMessages, setOptimisticMessages] = useState<LocalMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [structuredUi, setStructuredUi] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const { data: persistedMessages = [] } = useQuery({
    queryKey: ["chat_messages", sessionId],
    enabled: !!sessionId && !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chat_messages")
        .select("id, role, content")
        .eq("session_id", sessionId!)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as LocalMessage[];
    },
  });

  useEffect(() => {
    setOptimisticMessages([]);
    textareaRef.current?.focus();
  }, [sessionId]);

  const messages = [...persistedMessages, ...optimisticMessages];
  const hasMessages = messages.length > 0;

  async function submitPrompt(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;
    if (!user) {
      toast.error("Please sign in as the owner to chat with AI Stacy and save sessions.");
      navigate({ to: "/auth" });
      return;
    }

    const tempId = `temp-${Date.now()}`;
    setOptimisticMessages((prev) => [...prev, { id: tempId, role: "user", content: trimmed }]);
    setInputText("");
    setIsSending(true);

    try {
      const res = await sendStacyMessage({
        data: {
          ...(sessionId ? { sessionId } : {}),
          message: trimmed,
          modelId,
          ...(attachment?.text ? { attachmentContext: attachment.text } : {}),
          ...(structuredUi ? { structuredUi: true } : {}),
        },
      });
      setAttachment(null);
      setOptimisticMessages([]);
      await queryClient.invalidateQueries({ queryKey: ["chat_sessions"] });
      await queryClient.invalidateQueries({ queryKey: ["chat_messages", res.sessionId] });
      if (!sessionId) {
        navigate({ to: "/sessions/$sessionId", params: { sessionId: res.sessionId } });
      }
    } catch (err) {
      setOptimisticMessages((prev) => prev.filter((m) => m.id !== tempId));
      toast.error(err instanceof Error ? err.message : "AI Stacy could not respond.");
    } finally {
      setIsSending(false);
      textareaRef.current?.focus();
    }
  }

  function handlePromptSubmit(msg: PromptInputMessage) {
    void submitPrompt(msg.text || inputText);
  }

  function toggleVoice() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const w = window as unknown as Record<string, unknown>;
    const Ctor = (w["SpeechRecognition"] ?? w["webkitSpeechRecognition"]) as
      (new () => SpeechRecognitionLike) | undefined;
    if (!Ctor) {
      toast.error(
        "Browser voice dictation is unavailable here. Type your prompt or use Chrome/Edge.",
      );
      return;
    }
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setIsListening(false);
      toast.error("Voice capture stopped. Check microphone permissions.");
    };
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  }

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    try {
      const text = await file.text();
      setAttachment({ name: file.name, text: text.slice(0, 12000) });
      toast.success(`Attached ${file.name}`);
    } catch {
      toast.error("Could not read file. Use a text/CSV/extracted PDF record.");
    }
  }

  const composer = (
    <div className="w-full max-w-3xl">
      {attachment && (
        <div className="mb-2 flex items-center justify-between rounded-lg border border-border bg-card/80 px-3 py-1.5 text-xs">
          <span className="truncate text-foreground">Attached: {attachment.name}</span>
          <button
            type="button"
            onClick={() => setAttachment(null)}
            aria-label="Remove attachment"
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <PromptInput
        onSubmit={handlePromptSubmit}
        className="rounded-xl border border-border bg-card/90 shadow-xl backdrop-blur-sm"
      >
        <PromptInputTextarea
          ref={textareaRef}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Ask AI Stacy about DeKalb County fixed-price houses, deeds, liens, redemption, or acquisition costs..."
          className="min-h-[64px] text-sm text-foreground placeholder:text-muted-foreground"
        />
        <PromptInputFooter className="flex items-center justify-between gap-2 border-t border-border/50 px-2.5 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="AI Stacy model"
              value={modelId}
              onChange={(e) => setModelId(e.target.value as StacyModelId)}
              className="rounded-md border border-border bg-secondary px-2 py-1 text-xs text-secondary-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {STACY_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={isListening ? "Stop voice input" : "Start voice input"}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary px-2 py-1 text-xs text-secondary-foreground hover:bg-accent"
            >
              {isListening ? (
                <MicOff className="h-3.5 w-3.5 text-destructive" />
              ) : (
                <Mic className="h-3.5 w-3.5 text-crown" />
              )}
              <span className="hidden sm:inline">{isListening ? "Listening" : "Voice"}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.csv,.md,.json,.pdf"
              className="hidden"
              onChange={(e) => void handleFileSelect(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach document"
              className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary px-2 py-1 text-xs text-secondary-foreground hover:bg-accent"
            >
              <Paperclip className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Attach</span>
            </button>
            <button
              type="button"
              aria-pressed={structuredUi}
              onClick={() => setStructuredUi((prev) => !prev)}
              aria-label={
                structuredUi ? "Disable structured OpenUI cards" : "Enable structured OpenUI cards"
              }
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors ${
                structuredUi
                  ? "border-crown/60 bg-crown/15 text-crown"
                  : "border-border bg-secondary text-secondary-foreground hover:bg-accent"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Cards</span>
            </button>
          </div>
          <PromptInputSubmit
            status={isSending ? "submitted" : "ready"}
            disabled={!inputText.trim() || isSending}
          />
        </PromptInputFooter>
      </PromptInput>
    </div>
  );

  if (!hasMessages) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        <RoyaltyWordmark />
        <p className="mt-2 text-xs text-muted-foreground">
          AI Stacy • DeKalb County, GA Fixed-Price Residential Acquisition Assistant
        </p>

        <div className="mt-7 flex w-full justify-center">{composer}</div>

        <div className="mt-6 grid w-full max-w-3xl grid-cols-1 gap-3 sm:grid-cols-3">
          {STACY_SUGGESTIONS.map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={() => void submitPrompt(card.prompt)}
              className="rounded-xl border border-border bg-card/75 p-3.5 text-left transition-colors hover:border-crown/50 hover:bg-card"
            >
              <p className="text-xs font-semibold text-foreground">{card.title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                {card.subtitle}
              </p>
            </button>
          ))}
        </div>

        <div className="mt-8 flex max-w-3xl flex-wrap items-center justify-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <ShieldAlert className="h-3.5 w-3.5 text-crown" />
            No fabricated listings, comps, or title status
          </span>
          <span>•</span>
          <Link
            to="/workspace/prime-index"
            className="text-foreground underline-offset-4 hover:underline"
          >
            Open Prime Property Index
          </Link>
          <span>•</span>
          <Link
            to="/workspace/documents"
            className="text-foreground underline-offset-4 hover:underline"
          >
            Import County PDF
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-49px)] flex-col md:h-screen">
      <Conversation className="flex-1">
        <ConversationContent className="mx-auto w-full max-w-3xl space-y-4 px-4 py-6">
          {messages.map((m) => (
            <Message key={m.id} from={m.role}>
              <MessageContent
                className={
                  m.role === "user"
                    ? "rounded-xl bg-chat-user px-4 py-2.5 text-sm text-chat-user-foreground"
                    : "bg-transparent px-0 py-1 text-sm text-foreground"
                }
              >
                {m.role === "assistant" ? (
                  <StacyMessageContent content={m.content} />
                ) : (
                  <p className="whitespace-pre-wrap">{m.content}</p>
                )}
              </MessageContent>
            </Message>
          ))}
          {isSending && (
            <Message from="assistant">
              <MessageContent className="bg-transparent px-0 py-1">
                <Shimmer className="text-xs">AI Stacy is analyzing DeKalb records...</Shimmer>
              </MessageContent>
            </Message>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="flex justify-center border-t border-border/60 bg-background/80 px-4 py-3 backdrop-blur-sm">
        {composer}
      </div>
    </div>
  );
}
