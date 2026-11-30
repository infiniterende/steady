"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { journalCoachQuestion, journalCoachWrapUp, saveJournal } from "@/app/app/actions";
import { COACH_ANSWER_MAX, COACH_TOPICS, coachBody, moodOf, normalizeTags, tagLabel, type CoachTopic, type CoachTurn } from "@/lib/journal";
import { PHOTOS_PER_ENTRY } from "@/lib/photos";
import { usePhotoUpload } from "@/components/journal/usePhotoUpload";

type Photo = { id: string; url: string };
type Asked = { topic: CoachTopic; question: string; followUp: boolean };
type WrapUp = { summary: string; title: string; mood: number | null; tags: string[]; advice: string };
export type SavedEntry = { title: string; body: string; mood: number | null; tags: string[] };

export function JournalInterview({
  day,
  photos,
  existing,
  onSaved,
}: {
  day: string;
  photos: Photo[];
  existing: SavedEntry;
  onSaved: (entry: SavedEntry) => void;
}) {
  const router = useRouter();
  const [turns, setTurns] = useState<CoachTurn[]>([]);
  const [asked, setAsked] = useState<Asked | null>({ topic: "today", question: COACH_TOPICS[0].question, followUp: false });
  const [wrap, setWrap] = useState<WrapUp | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [addedPhotos, setAddedPhotos] = useState(0);
  const [thinking, startThinking] = useTransition();
  const [saving, startSaving] = useTransition();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { upload, uploading, progress } = usePhotoUpload(day, photos.length, setError);

  const topicIndex = asked ? COACH_TOPICS.findIndex((t) => t.key === asked.topic) : COACH_TOPICS.length;
  const answered = turns.filter((t) => t.answer.trim()).length;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (asked && !thinking) inputRef.current?.focus({ preventScroll: true });
  }, [turns.length, asked, thinking, wrap]);

  const finish = (all: CoachTurn[]) => {
    setAsked(null);
    startThinking(async () => {
      const res = await journalCoachWrapUp({ turns: all });
      setWrap(res.ok ? res : { summary: "", title: "", mood: null, tags: [], advice: "" });
    });
  };

  const submit = (skip = false) => {
    if (!asked || thinking) return;
    let answer = skip ? "" : draft.trim();
    if (!answer && asked.topic === "photos" && addedPhotos) answer = `[added ${addedPhotos} photo${addedPhotos > 1 ? "s" : ""}]`;
    const all = [...turns, { topic: asked.topic, question: asked.question, answer }];
    setTurns(all);
    setDraft("");
    setAddedPhotos(0);

    const next = COACH_TOPICS[topicIndex + 1];
    // One follow-up per topic, never on a follow-up, a skipped answer, or the advice question.
    const mayFollowUp = !asked.followUp && !!answer && asked.topic !== "advice";
    if (!next && !mayFollowUp) return finish(all);

    setAsked(null);
    startThinking(async () => {
      const res = await journalCoachQuestion({ day, turns: all, topic: next?.key ?? asked.topic, mayFollowUp });
      if (!res.ok) {
        setError(res.error);
        return next ? setAsked({ topic: next.key, question: next.question, followUp: false }) : finish(all);
      }
      if (res.followUp) setAsked({ topic: asked.topic, question: res.question, followUp: true });
      else if (next) setAsked({ topic: next.key, question: res.question, followUp: false });
      else finish(all);
    });
  };

  const save = () => {
    if (!wrap) return;
    const entry: SavedEntry = {
      title: existing.title || wrap.title,
      mood: existing.mood ?? wrap.mood,
      body: [existing.body.trim(), coachBody(wrap.summary, wrap.advice)].filter(Boolean).join("\n\n"),
      tags: normalizeTags([...existing.tags, ...wrap.tags]),
    };
    startSaving(async () => {
      const res = await saveJournal({ day, ...entry });
      if (!res.ok) return setError(res.error);
      onSaved(entry);
    });
  };

  const restart = () => {
    setTurns([]);
    setWrap(null);
    setDraft("");
    setError("");
    setAsked({ topic: "today", question: COACH_TOPICS[0].question, followUp: false });
  };

  const suggestedMood = wrap && moodOf(existing.mood ?? wrap.mood);

  return (
    <div>
      {/* progress */}
      <div className="mb-5 flex flex-wrap gap-1.5" aria-label="Questions">
        {COACH_TOPICS.map((t, i) => {
          const state = i < topicIndex ? "done" : i === topicIndex ? "now" : "todo";
          return (
            <span
              key={t.key}
              className="rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em]"
              style={{
                background: state === "now" ? "#5B4A3F" : state === "done" ? "#EEF3E3" : "#F7F4F1",
                color: state === "now" ? "#fff" : state === "done" ? "#6F8A3A" : "#9A8F86",
              }}
            >
              {t.label}
            </span>
          );
        })}
      </div>

      {/* conversation */}
      <div className="flex flex-col gap-3" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className="flex flex-col gap-3">
            <Coach>{t.question}</Coach>
            {t.answer ? <Me>{t.answer.replace(/^\[added (\d+) photos?\]$/, (_, n) => `Added ${n} photo${n === "1" ? "" : "s"}`)}</Me> : <Skipped />}
          </div>
        ))}
        {asked && <Coach>{asked.question}</Coach>}
        {thinking && <Coach><Dots /></Coach>}
        {wrap && (
          <>
            <Coach>
              {answered
                ? "Thank you for sharing all of that. Here's today's entry, written from what you told me."
                : "No answers yet. That's okay. You can start again or switch to writing."}
            </Coach>
            {wrap.summary && (
              <article className="rounded-[20px] border border-[#EDE8E3] bg-[#FFFDFB] p-5">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#9A8F86]">Today&apos;s entry</div>
                {(existing.title || wrap.title) && <h3 className="mb-2 text-[20px] font-bold tracking-[-0.02em] text-[#4A3D34]">{existing.title || wrap.title}</h3>}
                <div className="whitespace-pre-line text-[15px] leading-[1.7] text-[#5B4A3F]">{wrap.summary}</div>
                {wrap.advice && (
                  <div className="mt-4 rounded-2xl bg-[#F7F4F1] p-4">
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#9A8F86]">Advice from Steady</div>
                    <div className="whitespace-pre-line text-[14px] leading-[1.6] text-[#5B4A3F]">{wrap.advice}</div>
                  </div>
                )}
                {(suggestedMood || wrap.tags.length > 0) && (
                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    {suggestedMood && (
                      <span className="rounded-full bg-[#F7F4F1] px-2.5 py-1 text-[12px] font-semibold text-[#5B4A3F]">
                        {suggestedMood.emoji} {suggestedMood.label}
                      </span>
                    )}
                    {wrap.tags.map((t) => (
                      <span key={t} className="rounded-full bg-[#EEF3E3] px-2.5 py-1 text-[12px] font-semibold text-[#6F8A3A]">#{tagLabel(t)}</span>
                    ))}
                  </div>
                )}
              </article>
            )}
            {!wrap.advice && turns.some((t) => t.topic === "advice" && t.answer.trim()) && (
              <Coach>I couldn&apos;t put advice together just now. Your question is in the entry, so you can come back to it.</Coach>
            )}
          </>
        )}
        <div ref={endRef} />
      </div>

      {/* photos for the photo question */}
      {asked?.topic === "photos" && photos.length > 0 && (
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {photos.map((p) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p.id} src={p.url} alt="" className="h-16 w-16 rounded-xl object-cover" />
          ))}
        </div>
      )}

      {error && <div className="mt-3 text-xs text-[#D9534F]">{error}</div>}

      {/* answer box */}
      {asked && (
        <div className="mt-5 rounded-[22px] border border-[#EDE8E3] bg-white p-2 shadow-[0_10px_30px_rgba(91,74,63,0.08)]">
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, COACH_ANSWER_MAX))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            rows={3}
            placeholder={asked.topic === "photos" ? "Add a photo, or tell me about one…" : "Type your answer…"}
            aria-label="Your answer"
            className="block w-full resize-none border-0 bg-transparent px-3 py-2 text-[16px] leading-[1.6] text-[#5B4A3F] outline-none placeholder:text-[#C9C0B8]"
          />
          <div className="flex flex-wrap items-center gap-2 px-1 pb-1">
            {asked.topic === "photos" && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  className="hidden"
                  aria-label="Add photos"
                  onChange={(e) => {
                    upload(e.target.files, (n) => {
                      setAddedPhotos((a) => a + n);
                      router.refresh();
                    });
                    e.target.value = "";
                  }}
                />
                <Pill onClick={() => fileRef.current?.click()} disabled={uploading || photos.length >= PHOTOS_PER_ENTRY}>
                  {uploading ? progress || "Uploading…" : addedPhotos ? "Add another" : "Add photo"}
                </Pill>
              </>
            )}
            <Pill onClick={() => submit(true)} disabled={uploading}>Skip</Pill>
            {answered > 0 && <Pill onClick={() => { const all = draft.trim() ? [...turns, { ...asked, answer: draft.trim() }] : turns; setTurns(all); setDraft(""); finish(all); }} disabled={uploading}>Finish now</Pill>}
            <button
              type="button"
              onClick={() => submit()}
              disabled={uploading || (!draft.trim() && !(asked.topic === "photos" && addedPhotos))}
              title="Send (Enter)"
              aria-label="Send answer"
              className="ml-auto grid h-11 w-11 cursor-pointer place-items-center rounded-full border-0 bg-[#A9C46C] text-white shadow-[0_6px_16px_rgba(169,196,108,0.5)] transition hover:bg-[#98B55A] disabled:cursor-default disabled:opacity-40"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" style={{ fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" }}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </button>
          </div>
        </div>
      )}

      {/* wrap-up */}
      {wrap && (
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {answered > 0 && (
            <>
              <button
                type="button"
                onClick={save}
                disabled={saving}
                className="cursor-pointer rounded-full border-0 bg-[#A9C46C] px-5 py-2.5 text-[13px] font-bold text-white shadow-[0_6px_16px_rgba(169,196,108,0.5)] hover:bg-[#98B55A] disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save entry"}
              </button>
            </>
          )}
          <Pill onClick={restart} disabled={saving}>Start over</Pill>
          {answered > 0 && <span className="text-[12px] text-[#9A8F86]">You can edit it after saving.</span>}
        </div>
      )}
    </div>
  );
}

function Coach({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#F4E4DC] text-[13px]" aria-hidden>✦</span>
      <div className="max-w-[85%] rounded-[18px] rounded-tl-md bg-[#F7F4F1] px-4 py-2.5 text-[15px] leading-[1.55] text-[#4A3D34]">{children}</div>
    </div>
  );
}

function Me({ children }: { children: React.ReactNode }) {
  return (
    <div className="ml-auto max-w-[85%] whitespace-pre-line rounded-[18px] rounded-tr-md bg-[#EEF3E3] px-4 py-2.5 text-[15px] leading-[1.55] text-[#4A3D34]">
      {children}
    </div>
  );
}

function Skipped() {
  return <div className="ml-auto text-xs italic text-[#9A8F86]">Skipped</div>;
}

function Dots() {
  return (
    <span className="inline-flex gap-1 py-1" aria-label="Thinking">
      {[0, 1, 2].map((i) => (
        <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#9A8F86]" style={{ animationDelay: `${i * 120}ms` }} />
      ))}
    </span>
  );
}

function Pill({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="cursor-pointer rounded-full border border-[#E6E0DA] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#5B4A3F] hover:bg-[#F7F4F1] disabled:cursor-default disabled:opacity-50"
    >
      {children}
    </button>
  );
}
