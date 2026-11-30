import { moodOf, tagLabel, themeInsights } from "@/lib/journal";

type Entry = { day: string; mood: number | null; title: string; body: string; tags: string[] };

/** What the journal keeps coming back to, and how those days tend to feel. */
export function JournalInsights({ entries }: { entries: Entry[] }) {
  const { stats, insights } = themeInsights(entries);
  const top = stats.slice(0, 6);
  const max = Math.max(1, ...top.map((s) => s.count));

  return (
    <>
      <div className="mb-4">
        <h2 className="text-[19px] font-bold text-[#4A3D34]">Themes</h2>
        <p className="text-[12px] text-[#9A8F86]">What you write about most, from your last {entries.length} {entries.length === 1 ? "entry" : "entries"}</p>
      </div>

      {top.length === 0 ? (
        <p className="text-[13px] text-[#9A8F86]">Themes appear here once you&apos;ve written a few entries.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {top.map((s) => {
            const m = s.avgMood ? moodOf(Math.round(s.avgMood)) : null;
            return (
              <li key={s.tag} className="flex items-center gap-2 text-[13px]">
                <span className="w-[86px] shrink-0 truncate font-semibold text-[#5B4A3F]">#{tagLabel(s.tag)}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#F7F4F1]">
                  <span className="block h-full rounded-full bg-[#A9C46C]" style={{ width: `${(s.count / max) * 100}%` }} />
                </span>
                <span className="w-5 text-right font-mono text-[12px] text-[#7E7369]">{s.count}</span>
                <span className="w-5 text-center" title={m ? `Usually ${m.label.toLowerCase()}` : "No mood logged"}>{m?.emoji ?? ""}</span>
              </li>
            );
          })}
        </ul>
      )}

      {insights.length > 0 && (
        <div className="mt-4 flex flex-col gap-2">
          {insights.map((i) => (
            <p
              key={i.text}
              className="m-0 rounded-2xl px-3.5 py-2.5 text-[13px] leading-[1.5] text-[#5B4A3F]"
              style={{ background: i.tone === "up" ? "#EEF3E3" : i.tone === "down" ? "#FBEDE6" : "#F7F4F1" }}
            >
              {i.text}
            </p>
          ))}
        </div>
      )}
      {top.length > 0 && insights.length === 0 && (
        <p className="mt-4 text-[12px] text-[#9A8F86]">Pick a mood on your entries and patterns between themes and mood will show up here.</p>
      )}
    </>
  );
}
