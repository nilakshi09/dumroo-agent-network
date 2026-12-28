"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNetwork } from "./network-provider";
import { Button, Status } from "./ui";

const LINKS = [
  { href: "/network", label: "Network" },
  { href: "/task", label: "Task room" },
  { href: "/attacks", label: "Attack Lab" },
  { href: "/activity", label: "Activity" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { running, error, retry } = useNetwork();

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-page">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4 sm:px-6">
        <Link
          href="/"
          className="group flex min-h-12 items-center gap-2.5 font-display text-lg font-semibold"
        >
          <svg viewBox="0 0 32 32" className="size-6 transition-transform duration-200 group-hover:scale-110" aria-hidden>
            <path d="M6 16 24 7M6 16l18 9" className="stroke-accent" strokeWidth="2.5" />
            <circle cx="7" cy="16" r="5" className="fill-accent" />
            <circle cx="25" cy="7" r="4" className="fill-ink" />
            <circle cx="25" cy="25" r="4" className="fill-ink" />
          </svg>
          Agent Network
        </Link>
        {running && (
          <Link href="/task" className="ml-auto sm:order-last">
            <Status tone="active">Task running</Status>
          </Link>
        )}
        <nav
          aria-label="Main"
          className="-mx-2 flex w-full sm:mx-0 sm:w-auto"
        >
          {LINKS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className="flex min-h-12 items-center border-b-2 border-transparent px-2 text-sm whitespace-nowrap text-muted transition-colors hover:border-muted hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-ink sm:px-3"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
      {error && (
        <div role="alert" className="border-t border-line bg-raised">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
            <Status tone="bad">{error}</Status>
            <Button onClick={retry}>Try again</Button>
          </div>
        </div>
      )}
    </header>
  );
}
