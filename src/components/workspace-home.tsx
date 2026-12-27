"use client";

import {
  ArrowUp,
  ChevronDown,
  FileText,
  Mic,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { DragEvent as ReactDragEvent, FormEvent } from "react";
import type { NvidiaProviderStatus } from "@/lib/providers/nvidia";

type LocalAttachment = { key: string; name: string };
type ConversationSummary = { id: string; title: string; updatedAt: string };
type ConversationMessage = { id: string; role: "user" | "assistant"; content: string };
type ConversationPage = {
  conversation: { id: string; title: string };
  messages: ConversationMessage[];
  hasMore: boolean;
  nextCursor: number | null;
};
type PublicProviderStatus = Pick<NvidiaProviderStatus, "ready" | "model" | "modelLabel" | "reason">;

function attachmentKey(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

async function responseError(response: Response) {
  try {
    const payload = await response.json() as { message?: string };
    return payload.message || "The request failed. Try again.";
  } catch {
    return "The request failed. Try again.";
  }
}

export function WorkspaceHome({
  providerStatus,
  previewMode = false,
}: {
  providerStatus: PublicProviderStatus;
  previewMode?: boolean;
}) {
  const [prompt, setPrompt] = useState("");
  const [attachments, setAttachments] = useState<LocalAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversationTitle, setConversationTitle] = useState("");
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const [olderMessagesCursor, setOlderMessagesCursor] = useState<number | null>(null);
  const [isLoadingOlderMessages, setIsLoadingOlderMessages] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [isLoadingConversations, setIsLoadingConversations] = useState(!previewMode);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const threadRef = useRef<HTMLElement>(null);
  const scrollThreadToBottomRef = useRef(false);
  const viewVersionRef = useRef(0);

  useEffect(() => {
    if (previewMode) return;

    let active = true;
    fetch("/api/conversations", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        return response.json() as Promise<{ conversations: ConversationSummary[] }>;
      })
      .then((payload) => {
        if (active) setConversations(payload.conversations);
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Conversation history is unavailable.");
      })
      .finally(() => {
        if (active) setIsLoadingConversations(false);
      });

    return () => { active = false; };
  }, [previewMode]);

  useEffect(() => {
    if (!scrollThreadToBottomRef.current) return;
    const thread = threadRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
    scrollThreadToBottomRef.current = false;
  }, [conversationId, messages.length]);

  useEffect(() => {
    function resetDraft() {
      viewVersionRef.current += 1;
      scrollThreadToBottomRef.current = false;
      setPrompt("");
      setAttachments([]);
      setConversationId(null);
      setConversationTitle("");
      setMessages([]);
      setHasOlderMessages(false);
      setOlderMessagesCursor(null);
      setIsLoadingOlderMessages(false);
      setIsLoadingConversation(false);
      setError("");
      if (promptRef.current) {
        promptRef.current.style.height = "auto";
        promptRef.current.focus();
      }
    }

    window.addEventListener("artex:new-chat", resetDraft);
    return () => window.removeEventListener("artex:new-chat", resetDraft);
  }, []);

  function addFiles(fileList: FileList | File[]) {
    const pickedFiles = Array.from(fileList).map((file) => ({
      key: attachmentKey(file),
      name: file.name,
    }));

    setAttachments((current) => {
      const knownKeys = new Set(current.map((file) => file.key));
      return [...current, ...pickedFiles.filter((file) => !knownKeys.has(file.key))];
    });
  }

  function handleDrop(event: ReactDragEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files.length) addFiles(event.dataTransfer.files);
  }

  async function openConversation(id: string) {
    const viewVersion = ++viewVersionRef.current;
    setError("");
    setIsLoadingConversation(true);
    setPrompt("");
    setAttachments([]);
    setConversationId(null);
    setConversationTitle("");
    setMessages([]);
    setHasOlderMessages(false);
    setOlderMessagesCursor(null);
    setIsLoadingOlderMessages(false);

    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(id)}`, { cache: "no-store" });
      if (!response.ok) throw new Error(await responseError(response));
      const payload = await response.json() as ConversationPage;
      if (viewVersion === viewVersionRef.current) {
        scrollThreadToBottomRef.current = true;
        setConversationId(payload.conversation.id);
        setConversationTitle(payload.conversation.title);
        setMessages(payload.messages);
        setHasOlderMessages(payload.hasMore);
        setOlderMessagesCursor(payload.nextCursor);
      }
    } catch (requestError) {
      if (viewVersion === viewVersionRef.current) {
        setError(requestError instanceof Error ? requestError.message : "Conversation could not be opened.");
      }
    } finally {
      if (viewVersion === viewVersionRef.current) setIsLoadingConversation(false);
    }
  }

  async function loadOlderMessages() {
    const id = conversationId;
    const cursor = olderMessagesCursor;
    if (!id || cursor === null || isLoadingOlderMessages) return;

    const viewVersion = viewVersionRef.current;
    setIsLoadingOlderMessages(true);
    setError("");
    try {
      const response = await fetch(
        `/api/conversations/${encodeURIComponent(id)}?before=${cursor}`,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error(await responseError(response));
      const payload = await response.json() as ConversationPage;
      if (viewVersion === viewVersionRef.current) {
        setMessages((current) => {
          const currentIds = new Set(current.map((message) => message.id));
          const earlier = payload.messages.filter((message) => !currentIds.has(message.id));
          return [...earlier, ...current];
        });
        setHasOlderMessages(payload.hasMore);
        setOlderMessagesCursor(payload.nextCursor);
      }
    } catch (requestError) {
      if (viewVersion === viewVersionRef.current) {
        setError(requestError instanceof Error ? requestError.message : "Earlier messages could not be loaded.");
      }
    } finally {
      if (viewVersion === viewVersionRef.current) setIsLoadingOlderMessages(false);
    }
  }

  async function deleteConversation(id: string) {
    if (!window.confirm("Delete this conversation and all of its messages? This cannot be undone.")) return;
    const viewVersion = viewVersionRef.current;
    setError("");
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await responseError(response));
      setConversations((current) => current.filter((item) => item.id !== id));
      if (conversationId === id && viewVersion === viewVersionRef.current) {
        viewVersionRef.current += 1;
        setConversationId(null);
        setConversationTitle("");
        setMessages([]);
        setHasOlderMessages(false);
        setOlderMessagesCursor(null);
        setIsLoadingOlderMessages(false);
        setPrompt("");
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Conversation could not be deleted.");
    }
  }

  async function sendPrompt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = prompt.trim();
    if (previewMode || !message || !providerStatus.ready || isSending || isLoadingConversation || isLoadingConversations || attachments.length) return;

    const viewVersion = viewVersionRef.current;
    setError("");
    setIsSending(true);
    try {
      const response = await fetch("/api/conversations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ conversationId, message }),
      });
      if (!response.ok) throw new Error(await responseError(response));

      const payload = await response.json() as {
        conversation: ConversationSummary;
        messages: ConversationMessage[];
      };
      setConversations((current) => [
        payload.conversation,
        ...current.filter((item) => item.id !== payload.conversation.id),
      ].slice(0, 50));
      if (viewVersion === viewVersionRef.current) {
        scrollThreadToBottomRef.current = true;
        setConversationId(payload.conversation.id);
        setConversationTitle(payload.conversation.title);
        setMessages((current) => [...current, ...payload.messages]);
        setPrompt("");
        if (promptRef.current) promptRef.current.style.height = "auto";
      }
    } catch (requestError) {
      if (viewVersion === viewVersionRef.current) {
        setError(requestError instanceof Error ? requestError.message : "The message could not be sent.");
      }
    } finally {
      setIsSending(false);
    }
  }

  const canSend = !previewMode && Boolean(prompt.trim()) && providerStatus.ready && !isSending && !isLoadingConversation && !isLoadingConversations && !attachments.length;

  return (
    <div className={`home-page${conversationId ? " has-conversation" : ""}`}>
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-greeting">
          <span className="greeting-mark" aria-hidden="true">
            <Sparkles size={24} strokeWidth={1.8} />
          </span>
          <h1 id="home-title">{conversationTitle || "Evening, how are things?"}</h1>
        </div>

        {isLoadingConversation ? <p className="conversation-loading" role="status">Loading conversation…</p> : null}

        {messages.length ? (
          <section ref={threadRef} className="conversation-thread" aria-label="Conversation messages">
            {hasOlderMessages ? (
              <button
                className="conversation-history-button"
                type="button"
                disabled={isLoadingOlderMessages}
                onClick={() => void loadOlderMessages()}
              >
                {isLoadingOlderMessages ? "Loading earlier messages…" : "Load earlier messages"}
              </button>
            ) : null}
            {messages.map((message) => (
              <article className={`conversation-message is-${message.role}`} key={message.id}>
                <span className="conversation-message-role">{message.role === "user" ? "You" : "Artex"}</span>
                <p>{message.content}</p>
              </article>
            ))}
          </section>
        ) : null}

        {isSending ? <p className="conversation-loading" role="status">NVIDIA is responding…</p> : null}

        <form className={`composer-card${isDragging ? " is-dragging" : ""}`} onSubmit={sendPrompt}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false);
          }}
          onDrop={handleDrop}
        >
          {isDragging ? <div className="drop-overlay">Drop files to add them to this local draft</div> : null}
          <textarea
            ref={promptRef}
            className="composer-input"
            value={prompt}
            onChange={(event) => {
              setPrompt(event.target.value);
              event.currentTarget.style.height = "auto";
              event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 200)}px`;
            }}
            placeholder="Message Artex…"
            rows={2}
            maxLength={12_000}
            aria-label="Write a prompt"
            aria-describedby="composer-disclaimer"
            disabled={isSending || isLoadingConversation}
          />

          {attachments.length ? (
            <div className="attachment-list" aria-label="Files selected locally">
              {attachments.map((file) => (
                <div className="attachment-chip" key={file.key}>
                  <FileText size={13} aria-hidden="true" />
                  <span title={file.name}>{file.name}</span>
                  <button
                    type="button"
                    className="attachment-remove"
                    aria-label={`Remove ${file.name}`}
                    onClick={() => setAttachments((current) => current.filter((item) => item.key !== file.key))}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          <div className="composer-footer">
            <input
              ref={fileInputRef}
              className="visually-hidden"
              type="file"
              multiple
              accept="image/*,.pdf,.txt,.md,.csv,.json,.doc,.docx"
              onChange={(event) => {
                if (event.target.files) addFiles(event.target.files);
                event.target.value = "";
              }}
              aria-label="Choose files for this local draft"
            />
            <button
              className="attach-button"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Select files (kept in this browser tab only)"
              aria-label="Attach files"
            >
              <Plus size={18} strokeWidth={1.8} />
            </button>
            <div className="composer-footer-actions">
              <button
                className="voice-button"
                type="button"
                disabled
                title="Voice input is not connected in this preview."
                aria-label="Voice input unavailable"
              >
                <Mic size={16} strokeWidth={1.8} />
              </button>
              <button
                className="send-button"
                type="submit"
                disabled={!canSend}
                title={attachments.length ? "Remove local attachments; file uploads are not supported yet." : providerStatus.ready ? "Send prompt to NVIDIA and save this conversation." : "Configure an operator-managed NVIDIA API key first."}
                aria-label="Send prompt to NVIDIA"
              >
                <ArrowUp size={17} strokeWidth={2} />
              </button>
            </div>
          </div>
        </form>

        <div className="composer-status-row">
          <Link className="project-selector" href="/projects">
            Project <ChevronDown size={13} aria-hidden="true" />
          </Link>
          <Link className="provider-selector" href="/providers">
            <span className={`provider-state-dot${providerStatus.ready ? " is-ready" : ""}`} />
            {providerStatus.ready ? `NVIDIA · ${providerStatus.modelLabel}` : "NVIDIA not configured"}
            <ChevronDown size={13} aria-hidden="true" />
          </Link>
        </div>
        <p className="preview-disclaimer" id="composer-disclaimer">
          {providerStatus.ready
            ? "Sending transmits this message and prior conversation context to NVIDIA; successful turns are saved until deleted. Selected files stay local."
            : "Prompts are not sent or saved until an operator configures the NVIDIA API key. Selected files stay in this browser."}
        </p>
        {attachments.length ? <p className="composer-file-warning">Remove local files before sending. File upload is not implemented.</p> : null}
        {error ? <p className="conversation-error" role="alert">{error}</p> : null}
      </section>

      <section className="recent-conversations" aria-labelledby="conversations-title">
        <div className="recent-artifacts-heading">
          <div>
            <h2 id="conversations-title">Recent conversations</h2>
            <small>Stored until you delete them.</small>
          </div>
          <span className="conversation-count">{conversations.length}</span>
        </div>
        {isLoadingConversations ? <p className="conversation-list-empty">Loading conversations…</p> : null}
        {!isLoadingConversations && !conversations.length ? (
          <p className="conversation-list-empty">Your saved conversations will appear here.</p>
        ) : null}
        {conversations.length ? (
          <ul className="conversation-list">
            {conversations.map((conversation) => (
              <li className={conversation.id === conversationId ? "is-current" : ""} key={conversation.id}>
                <button className="conversation-open" type="button" disabled={isLoadingConversation || isSending} onClick={() => void openConversation(conversation.id)}>
                  <span>{conversation.title}</span>
                  <small>{new Date(conversation.updatedAt).toLocaleDateString()}</small>
                </button>
                <button
                  className="conversation-delete"
                  type="button"
                  disabled={isLoadingConversation || isSending}
                  aria-label={`Delete conversation: ${conversation.title}`}
                  title="Delete conversation"
                  onClick={() => void deleteConversation(conversation.id)}
                >
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="recent-artifacts" aria-labelledby="artifacts-title">
        <div className="recent-artifacts-heading">
          <h2 id="artifacts-title">Recent artifacts</h2>
          <Link href="/library">View all</Link>
        </div>
        <div className="artifact-empty">
          <div className="artifact-thumbnail" aria-hidden="true">
            <FileText size={20} strokeWidth={1.5} />
          </div>
          <div className="artifact-empty-copy">
            <span>No artifacts yet</span>
            <small>Generated files will appear here.</small>
          </div>
        </div>
      </section>
    </div>
  );
}
