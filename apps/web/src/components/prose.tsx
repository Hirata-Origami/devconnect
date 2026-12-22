const LINK = /(https:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

/** Plain text people wrote: paragraphs kept, https links made clickable, nothing else. */
export function Prose({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`max-w-prose leading-relaxed break-words whitespace-pre-wrap ${className}`}>
      {text.split(LINK).map((part, i) =>
        i % 2 === 1 ? (
          <a
            key={i}
            href={part}
            rel="noopener noreferrer nofollow ugc"
            className="underline underline-offset-4"
          >
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </div>
  );
}
