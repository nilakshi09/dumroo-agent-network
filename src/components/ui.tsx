import type { ComponentProps, ReactNode } from "react";

const VARIANTS = {
  primary: "bg-accent text-on-accent hover:brightness-110",
  secondary: "border border-line bg-surface hover:border-muted hover:bg-raised",
  danger: "border border-bad/60 text-bad hover:border-bad hover:bg-bad/15",
};

export function buttonClass(variant: keyof typeof VARIANTS = "secondary") {
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${VARIANTS[variant]}`;
}

export function Button({
  variant,
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      type="button"
      className={`${buttonClass(variant)} ${className}`}
      {...props}
    />
  );
}

const TONES = {
  neutral: { text: "text-muted", icon: "M4 8h8" },
  active: { text: "text-accent", icon: "M8 4.5V8l2.5 1.5M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z" },
  good: { text: "text-good", icon: "m4 8.5 2.5 2.5L12 5.5" },
  bad: { text: "text-bad", icon: "m5 5 6 6m0-6-6 6" },
};
export type Tone = keyof typeof TONES;

/** A status in words, with an icon, so it never relies on colour alone. */
export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 align-bottom text-sm whitespace-nowrap ${TONES[tone].text}`}
    >
      <svg
        viewBox="0 0 16 16"
        className="size-4 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d={TONES[tone].icon} />
      </svg>
      {children}
    </span>
  );
}

export function PageTitle({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        {title}
      </h1>
      {children && <p className="mt-3 max-w-2xl text-muted">{children}</p>}
    </div>
  );
}

export function Panel({
  className = "",
  ...props
}: ComponentProps<"section">) {
  return (
    <section
      className={`rounded-2xl border border-line bg-surface p-5 sm:p-6 ${className}`}
      {...props}
    />
  );
}
