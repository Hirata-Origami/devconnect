export interface PersonLook {
  displayName: string;
  avatarUrl?: string | null;
}

const TONES = ["bg-[var(--indigo-600)]", "bg-joined", "bg-[var(--indigo-500)]"];
const SIZES = {
  sm: "size-9 text-sm",
  md: "size-12 text-base",
  lg: "size-16 text-xl",
  xl: "size-20 text-2xl",
};

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => [...w][0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Decorative: the person's name is always written next to it. */
export function Avatar({ person, size = "md" }: { person: PersonLook; size?: keyof typeof SIZES }) {
  const tone =
    TONES[[...person.displayName].reduce((n, c) => n + c.charCodeAt(0), 0) % TONES.length];
  if (person.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- small, already sized by GitHub's CDN
      <img
        src={person.avatarUrl}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        className={`${SIZES[size]} bg-canvas flex-none rounded-full object-cover`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`font-display grid flex-none place-items-center rounded-full font-extrabold text-white ${SIZES[size]} ${tone}`}
    >
      {initials(person.displayName)}
    </span>
  );
}
