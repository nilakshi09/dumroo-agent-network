"use client";

import { Button } from "@/components/ui";
import "./globals.css";

/** Shown when even the layout cannot load, usually because the database is down. */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong · Agent Network</title>
        <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            The network could not be loaded
          </h1>
          <p className="mt-3 mb-6 max-w-2xl text-muted">
            The database may be busy. Wait a few seconds, then try again.
          </p>
          <Button variant="primary" onClick={() => retry()}>
            Try again
          </Button>
        </main>
      </body>
    </html>
  );
}
