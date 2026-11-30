"use client";

import { useState, useTransition } from "react";
import { reflectJournal } from "@/app/app/actions";
import { formatDay } from "@/lib/dates";
import type { ReflectPeriod, Reflection } from "@/lib/journal";

const LABEL: Record<ReflectPeriod, string> = { week: "week", month: "month" };

/** "Reflect on my week / month": the latest saved reflection for each, and a button to write a new one. */
export function JournalReflect({ initial, today }: { initial: Partial<Record<ReflectPeriod, Reflection>>; today: string }) {
  const [period, setPeriod] = useState<ReflectPeriod>("week");
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<Partial<Record<ReflectPeriod, string>>>({});
  const [busy, setBusy] = useState<ReflectPeriod | null>(null);
  const [, start] = useTransition();

  const r = saved[period];
  const range = (x: Reflection) =>
    `${formatDay(x.startDay, { month: "short", day: "numeric" })} – ${formatDay(x.endDay, { month: "short", day: "numeric" })}`;

  const reflect = (p: ReflectPeriod) => {
    setBusy(p);
    setError((e) => ({ ...e, [p]: "" }));
    start(async () => {
      const res = await reflectJournal(p);
      if (res.ok) setSaved((s) => ({ ...s, [p]: res.reflection }));
      else setError((e) => ({ ...e, [p]: res.error }));
      setBusy(null);
    });
  };

  return (
    <>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-bold text-[#4A3D34]">Reflect</h2>
          <p className="text-[12px] text-[#9A8F86]">Look back over your entries</p>
        </div>
        <div role="tablist" aria-label="Period" className="inline-flex rounded-full bg-[#F7F4F1] p-0.5">
          {(["week", "month"] as const).map((p) => (
            <button
              key={p}
              role="tab"
              type="button"
              aria-selected={period === p}
              onClick={() => setPeriod(p)}
              className="cursor-pointer rounded-full border-0 px-3 py-1 text-[12px] font-semibold capitalize"
              style={{ background: period === p ? "#fff" : "transparent", color: period === p ? "#4A3D34" : "#9A8F86", boxShadow: period === p ? "0 2px 6px rgba(91,74,63,0.10)" : undefined }}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {busy === period ? (
        <div className="flex items-center gap-3 rounded-2xl bg-[#F7F4F1] px-4 py-5 text-[13px] text-[#7E7369]" aria-live="polite">
          <span className="inline-flex gap-1">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#9A8F86]" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </span>
          Reading your {LABEL[period]}…
        </div>
      ) : r ? (
        <article aria-live="polite">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#9A8F86]">
            {range(r)} · {r.entryCount} {r.entryCount === 1 ? "entry" : "entries"}
          </div>
          <h3 className="mb-2 text-[17px] font-bold leading-snug tracking-[-0.01em] text-[#4A3D34]">{r.headline}</h3>
          <div className="whitespace-pre-line text-[14px] leading-[1.65] text-[#5B4A3F]">{r.body}</div>
          {r.highlights.length > 0 && (
            <ul className="m-0 mt-3 flex list-none flex-col gap-1.5 p-0">
              {r.highlights.map((h) => (
                <li key={h} className="flex gap-2 text-[13px] leading-[1.5] text-[#5B4A3F]">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#A9C46C]" aria-hidden />
                  {h}
                </li>
              ))}
            </ul>
          )}
          {r.question && (
            <p className="m-0 mt-3 rounded-2xl bg-[#EEF3E3] px-3.5 py-2.5 text-[13px] leading-[1.5] text-[#4A3D34]">
              <span className="mb-0.5 block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6F8A3A]">To carry forward</span>
              {r.question}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-[#9A8F86]">
            <span>
              {r.endDay < today ? `Written ${formatDay(r.endDay, { month: "short", day: "numeric" })}` : "Written today"}
              {r.source === "stats" && " · from your stats"}
            </span>
            <button
              type="button"
              onClick={() => reflect(period)}
              disabled={busy !== null}
              className="ml-auto cursor-pointer rounded-full border border-[#E6E0DA] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#5B4A3F] hover:bg-[#F7F4F1] disabled:opacity-50"
            >
              Reflect again
            </button>
          </div>
        </article>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="m-0 text-[13px] leading-[1.5] text-[#7E7369]">
            Steady reads your entries from the last {period === "week" ? "7" : "30"} days and reflects back what happened, how you felt, and the patterns in between.
          </p>
          <button
            type="button"
            onClick={() => reflect(period)}
            disabled={busy !== null}
            className="cursor-pointer rounded-full border-0 bg-[#A9C46C] px-4 py-2.5 text-[13px] font-bold text-white shadow-[0_6px_16px_rgba(169,196,108,0.5)] hover:bg-[#98B55A] disabled:opacity-60"
          >
            Reflect on my {LABEL[period]}
          </button>
        </div>
      )}
      {error[period] && <p className="m-0 mt-3 text-[12px] text-[#D9534F]">{error[period]}</p>}
    </>
  );
}
