"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ActionButton, ActionForm, Submit, TextArea } from "@/components/action-form";
import { refreshSoon, useChannel } from "@/components/live";
import { button } from "@/components/ui";
import type { ChatMessage } from "@/server/chat/service";
import { reportContent } from "../../actions";
import { deleteMessage, markRead, sendMessage } from "../actions";

const TYPING_EVERY_MS = 2500;

interface Props {
  conversationId: string;
  me: string;
  people: { id: string; name: string }[];
  group: boolean;
  messages: ChatMessage[];
  earlier: string | null;
  latest: boolean;
  /** Why nobody can write here any more, if so. */
  closed: string | null;
}

export function Thread({
  conversationId,
  me,
  people,
  group,
  messages,
  earlier,
  latest,
  closed,
}: Props) {
  const router = useRouter();
  const [typing, setTyping] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastTypingSent = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const names = new Map(people.map((p) => [p.id, p.name]));
  const last = messages.at(-1);

  const channel = useChannel(
    `conversation:${conversationId}`,
    () => {
      setTyping(false);
      refreshSoon(router);
    },
    {
      typing: () => {
        setTyping(true);
        clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setTyping(false), TYPING_EVERY_MS * 2);
      },
    },
  );

  useEffect(() => () => clearTimeout(typingTimer.current), []);

  useEffect(() => {
    if (!latest || !last) return;
    end.current?.scrollIntoView({ block: "nearest" });
    if (last.senderId === me) return;
    const read = () => {
      if (document.visibilityState === "visible") void markRead(conversationId);
    };
    read();
    // A message that arrived in a hidden tab counts as read once the tab is shown.
    document.addEventListener("visibilitychange", read, { once: true });
    return () => document.removeEventListener("visibilitychange", read);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new last message matters
  }, [last?.id, latest, conversationId]);

  const sendTyping = () => {
    const now = Date.now();
    if (now - lastTypingSent.current < TYPING_EVERY_MS) return;
    lastTypingSent.current = now;
    void channel.current?.send({ type: "broadcast", event: "typing", payload: {} });
  };

  return (
    <>
      <div className="flex flex-col gap-4">
        {earlier && (
          <Link href={earlier} className={`${button.quiet} self-center`}>
            Earlier messages
          </Link>
        )}
        {messages.length === 0 && (
          <p className="text-ink-quiet py-8 text-center">
            Say hello, and say what you&apos;re building.
          </p>
        )}
        <ol className="flex flex-col gap-3" aria-label="Messages">
          {messages.map((m) => {
            const mine = m.senderId === me;
            return (
              <li
                key={m.id}
                className={`flex max-w-[85%] flex-col gap-1 ${mine ? "items-end self-end" : "items-start"}`}
              >
                {group && !mine && (
                  <span className="text-ink-quiet text-sm font-semibold">
                    {names.get(m.senderId) ?? "Someone who left"}
                  </span>
                )}
                <p
                  className={`rounded-control px-4 py-2.5 leading-relaxed break-words whitespace-pre-wrap ${
                    m.body === null
                      ? "border-line text-ink-quiet border italic"
                      : mine
                        ? "bg-primary text-on-primary"
                        : "bg-surface"
                  }`}
                >
                  {m.body ?? "Message deleted"}
                </p>
                <div className="flex items-center gap-1">
                  <time dateTime={m.at} suppressHydrationWarning className="text-ink-quiet text-xs">
                    {new Date(m.at).toLocaleString("en", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </time>
                  {m.body !== null &&
                    (mine ? (
                      <ActionButton
                        action={deleteMessage}
                        hidden={{ messageId: m.id }}
                        tone="quiet"
                        className="text-xs!"
                        confirm="Delete this message for everyone?"
                      >
                        Delete
                      </ActionButton>
                    ) : (
                      <ActionButton
                        action={reportContent}
                        hidden={{ type: "MESSAGE", id: m.id, reason: "other", detail: "" }}
                        tone="quiet"
                        className="text-xs!"
                        confirm="Report this message? A moderator will be able to read it."
                      >
                        Report
                      </ActionButton>
                    ))}
                </div>
              </li>
            );
          })}
        </ol>
        <p className="text-ink-quiet min-h-6 text-sm italic" aria-live="polite">
          {typing && "Typing..."}
        </p>
        <div ref={end} />
      </div>
      {!latest ? (
        <Link href={`/messages/${conversationId}`} className={`${button.secondary} self-center`}>
          Back to the latest
        </Link>
      ) : closed ? (
        <p className="bg-surface rounded-control p-4 text-sm">{closed}</p>
      ) : (
        <div
          onInput={sendTyping}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            if (!(e.target instanceof HTMLTextAreaElement)) return;
            e.preventDefault();
            e.target.form?.requestSubmit();
          }}
          className="bg-canvas sticky bottom-20 pb-2 md:bottom-0"
        >
          <ActionForm
            action={sendMessage}
            hidden={{ conversationId }}
            resetOnSuccess
            quiet
            className="flex flex-wrap items-end gap-3"
          >
            <div className="min-w-0 flex-1">
              <TextArea
                name="body"
                label="Message"
                hideLabel
                rows={2}
                placeholder="Write a message"
                maxLength={4000}
              />
            </div>
            <Submit>Send</Submit>
          </ActionForm>
        </div>
      )}
    </>
  );
}
