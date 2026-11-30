"use client";

import { useState } from "react";
import { JournalComposer } from "@/components/journal/JournalComposer";
import { JournalInterview, type SavedEntry } from "@/components/journal/JournalInterview";

type Photo = { id: string; url: string };

/** Switches between the guided interview ("Talk it through") and free writing. */
export function JournalEditor(props: {
  day: string;
  today: string;
  entryId: string | null;
  initialMood: number | null;
  initialTitle: string;
  initialBody: string;
  initialTags: string[];
  prompt: string;
  photos: Photo[];
}) {
  const [mode, setMode] = useState<"talk" | "write">(props.initialBody.trim() ? "write" : "talk");
  // After the interview saves, the composer opens on exactly what was saved.
  const [saved, setSaved] = useState<SavedEntry | null>(null);
  const [version, setVersion] = useState(0);

  const entry = saved ?? { title: props.initialTitle, body: props.initialBody, mood: props.initialMood, tags: props.initialTags };

  return (
    <>
      <div role="tablist" aria-label="How to journal" className="mb-5 inline-flex rounded-full bg-[#F7F4F1] p-1">
        {(
          [
            ["talk", "Talk it through"],
            ["write", "Write"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={mode === key}
            onClick={() => setMode(key)}
            className="cursor-pointer rounded-full border-0 px-4 py-1.5 text-[13px] font-semibold transition"
            style={{
              background: mode === key ? "#fff" : "transparent",
              color: mode === key ? "#4A3D34" : "#9A8F86",
              boxShadow: mode === key ? "0 2px 8px rgba(91,74,63,0.10)" : undefined,
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "talk" ? (
        <JournalInterview
          day={props.day}
          photos={props.photos}
          existing={entry}
          onSaved={(e) => {
            setSaved(e);
            setVersion((v) => v + 1);
            setMode("write");
          }}
        />
      ) : (
        <JournalComposer
          key={version}
          {...props}
          initialTitle={entry.title}
          initialBody={entry.body}
          initialMood={entry.mood}
          initialTags={entry.tags}
        />
      )}
    </>
  );
}
