export type Sentiment = "negative" | "neutral" | "positive";

export const MOODS = [
  { value: 1, label: "Sad", emoji: "😢", sentiment: "negative" as Sentiment },
  { value: 2, label: "Anxious", emoji: "😟", sentiment: "negative" as Sentiment },
  { value: 3, label: "Neutral", emoji: "😐", sentiment: "neutral" as Sentiment },
  { value: 4, label: "Happy", emoji: "🙂", sentiment: "positive" as Sentiment },
  { value: 5, label: "Grateful", emoji: "😄", sentiment: "positive" as Sentiment },
] as const;

export const SENTIMENT = {
  negative: { label: "Negative", color: "#F0A35C", face: "☹" },
  neutral: { label: "Neutral", color: "#B9B4AE", face: "😐" },
  positive: { label: "Positive", color: "#A9C46C", face: "☺" },
} as const;

export const PROMPTS = [
  "What brought me joy today?",
  "What's something small that made a big difference in my day?",
  "What held today, and what slipped?",
  "Which block felt easiest, and which one did I dread?",
  "One thing I'd do differently tomorrow.",
  "What did I notice about my energy today?",
  "Who or what helped me show up?",
  "What's one small win worth remembering?",
];

export function moodOf(value: number | null | undefined) {
  return MOODS.find((m) => m.value === value) ?? null;
}

export function sentimentOf(value: number | null | undefined): Sentiment | null {
  return moodOf(value)?.sentiment ?? null;
}

/** Deterministic prompt for a day so it stays put across reloads. */
export function promptFor(day: string) {
  const n = day.split("-").reduce((a, p) => a + Number(p), 0);
  return PROMPTS[n % PROMPTS.length];
}

export function wordCount(text: string) {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

/** Consecutive journaled days ending today (or yesterday, if today isn't written yet). */
export function journalStreak(days: string[], today: string, addDays: (d: string, n: number) => string) {
  const set = new Set(days);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

/** Splits body text into blocks; lines ending in "?" are prompt questions. */
export function bodyBlocks(body: string) {
  return body
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => {
      const [first, ...rest] = b.split("\n");
      const isQuestion = /\?\s*$/.test(first) && first.length <= 240;
      return isQuestion ? { question: first.trim(), answer: rest.join("\n").trim() } : { question: null, answer: b };
    });
}

/* ---------------- Guided journal ("Talk it through") ---------------- */

export type CoachTopic = "today" | "feelings" | "memories" | "photos" | "learned" | "advice";
export type CoachTurn = { topic: CoachTopic; question: string; answer: string };

/** Asked in this order. `question` is also the scripted fallback when Claude isn't available. */
export const COACH_TOPICS: { key: CoachTopic; label: string; question: string; goal: string }[] = [
  { key: "today", label: "Today", question: "What happened today?", goal: "Ask what happened today." },
  { key: "feelings", label: "Feelings", question: "How are you feeling right now?", goal: "Ask how they are feeling, emotionally and physically." },
  { key: "memories", label: "Memories", question: "Is there a memory on your mind, from today or from long ago?", goal: "Ask about a memory worth keeping, from today or one that came back to them." },
  { key: "photos", label: "Photos", question: "Any photos you'd like to keep with today's entry?", goal: "Invite them to add photos from today (there is an upload button), or skip." },
  { key: "learned", label: "Learned", question: "What's something you learned today?", goal: "Ask what they learned today, about anything or about themselves." },
  { key: "advice", label: "Advice", question: "Is there anything you'd like advice on?", goal: "Ask if there is anything they would like advice on. Make it clear they can say no." },
];

export const COACH_ANSWER_MAX = 1500;

/** Your own answers as plain paragraphs: the summary used when Claude isn't available. */
export function answersSummary(turns: CoachTurn[]) {
  return turns
    .filter((t) => t.answer.trim() && t.topic !== "advice" && !/^\[added \d+ photos?\]$/.test(t.answer.trim()))
    .map((t) => {
      const a = t.answer.trim();
      return /[.!?…"')]$/.test(a) ? a : `${a}.`;
    })
    .join("\n\n");
}

/** The saved entry: the summary, then Steady's advice (if any) as its own block. */
export function coachBody(summary: string, advice: string) {
  return [summary.trim(), advice.trim() && `Advice from Steady\n${advice.trim()}`].filter(Boolean).join("\n\n");
}

/* ---------------- Theme tags ---------------- */

/**
 * The shared theme vocabulary. Claude picks from these keys after a guided session; for written
 * entries the keyword matcher below suggests them. Users can also add tags in their own words.
 * A keyword matches whole words, and keywords of 4+ letters also match longer forms ("stress" → "stressful").
 */
export const THEMES = [
  { key: "work", label: "Work", words: ["work", "job", "boss", "meeting", "office", "project", "deadline", "report", "colleague", "coworker", "client", "career", "email", "presentation"] },
  { key: "family", label: "Family", words: ["mom", "dad", "mum", "mother", "father", "sister", "brother", "family", "parent", "kids", "son", "daughter", "grandma", "grandpa", "wife", "husband", "aunt", "uncle", "cousin"] },
  { key: "friends", label: "Friends", words: ["friend", "hang out", "hung out", "party", "catch up", "caught up", "brunch", "roommate"] },
  { key: "love", label: "Love", words: ["partner", "boyfriend", "girlfriend", "date", "dating", "relationship", "romantic", "in love"] },
  { key: "health", label: "Health", words: ["doctor", "sick", "headache", "pain", "health", "illness", "medicine", "therapy", "therapist", "dentist", "injury"] },
  { key: "exercise", label: "Exercise", words: ["run", "ran", "running", "gym", "workout", "walk", "yoga", "swim", "bike", "cycling", "hike", "exercise", "stretch", "pilates", "lift"] },
  { key: "sleep", label: "Sleep", words: ["sleep", "slept", "tired", "nap", "insomnia", "exhausted", "bedtime", "woke"] },
  { key: "food", label: "Food", words: ["cook", "dinner", "lunch", "breakfast", "meal", "ate", "food", "recipe", "bake", "baking", "restaurant"] },
  { key: "nature", label: "Nature", words: ["river", "park", "garden", "beach", "forest", "mountain", "sunshine", "sunset", "rain", "outside", "outdoors", "nature", "trees", "lake", "ocean", "birds", "snow"] },
  { key: "learning", label: "Learning", words: ["learned", "learnt", "learn", "book", "course", "class", "study", "lesson", "podcast", "reading", "realized", "realised"] },
  { key: "creativity", label: "Creativity", words: ["paint", "draw", "music", "guitar", "piano", "sing", "creative", "design", "art", "writing", "poem", "craft"] },
  { key: "money", label: "Money", words: ["money", "rent", "bills", "budget", "salary", "spend", "spent", "savings", "debt", "paycheck", "expensive"] },
  { key: "home", label: "Home", words: ["home", "house", "apartment", "clean", "chores", "laundry", "tidy", "moving", "decorate"] },
  { key: "travel", label: "Travel", words: ["trip", "travel", "flight", "airport", "vacation", "holiday", "hotel", "train", "abroad"] },
  { key: "stress", label: "Stress", words: ["stress", "anxious", "anxiety", "worried", "worry", "overwhelm", "pressure", "panic", "nervous", "burnout", "frustrat"] },
  { key: "sadness", label: "Sadness", words: ["sad", "cry", "cried", "lonely", "grief", "upset", "hurt", "heartbroken", "depressed", "miss him", "miss her", "missing"] },
  { key: "gratitude", label: "Gratitude", words: ["grateful", "thankful", "appreciate", "blessed", "lucky", "gratitude"] },
  { key: "joy", label: "Joy", words: ["happy", "joy", "excited", "fun", "laugh", "proud", "delight", "wonderful", "amazing"] },
  { key: "calm", label: "Calm", words: ["calm", "peaceful", "relaxed", "relax", "quiet", "meditat", "breathe", "slow morning"] },
  { key: "growth", label: "Growth", words: ["goal", "habit", "progress", "procrastinat", "motivation", "focus", "productive", "discipline", "improve", "putting off"] },
  { key: "memories", label: "Memories", words: ["remember", "memory", "memories", "childhood", "nostalgi", "used to", "years ago", "grew up"] },
] as const;

export type ThemeKey = (typeof THEMES)[number]["key"];
export const THEME_KEYS = THEMES.map((t) => t.key) as ThemeKey[];
export const MAX_TAGS = 6;

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
const MATCHERS = THEMES.map((t) => ({
  key: t.key,
  re: new RegExp(`\\b(?:${t.words.map((w) => (w.length >= 4 ? `${escape(w)}\\w*` : `${escape(w)}\\b`)).join("|")})`, "gi"),
}));

/** Up to four themes whose keywords appear in the text, most mentioned first. */
export function suggestTags(text: string, max = 4): string[] {
  if (!text.trim()) return [];
  return MATCHERS.map((m) => ({ key: m.key, n: text.match(m.re)?.length ?? 0 }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, max)
    .map((x) => x.key);
}

/** Lowercase, trimmed, de-duplicated tags; letters, numbers, spaces and hyphens only. */
export function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const t of raw) {
    if (typeof t !== "string") continue;
    const v = t.toLowerCase().replace(/^#/, "").replace(/[^\p{L}\p{N} -]/gu, "").replace(/\s+/g, " ").trim().slice(0, 24);
    if (v && !out.includes(v)) out.push(v);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

export function tagLabel(tag: string) {
  return THEMES.find((t) => t.key === tag)?.label ?? tag.charAt(0).toUpperCase() + tag.slice(1);
}

/** Saved tags, or (for entries written before tags existed) the suggested ones. */
export function entryTags(e: { tags?: string[]; title: string; body: string }) {
  return e.tags?.length ? e.tags : suggestTags(`${e.title}\n${e.body}`);
}

export function sameTags(a: string[], b: string[]) {
  return a.length === b.length && a.every((t) => b.includes(t));
}

/* ---------------- Insights ---------------- */

export type ThemeStat = { tag: string; count: number; avgMood: number | null; lastDay: string };
export type Insight = { tone: "up" | "down" | "info"; text: string };

/** Per-theme counts and mood, plus a few plain-language observations. Entries are newest first. */
export function themeInsights(entries: { day: string; mood: number | null; title: string; body: string; tags?: string[] }[]) {
  const by = new Map<string, { count: number; moods: number[]; lastDay: string }>();
  for (const e of entries) {
    for (const tag of entryTags(e)) {
      const s = by.get(tag) ?? { count: 0, moods: [], lastDay: e.day };
      s.count++;
      if (e.mood) s.moods.push(e.mood);
      if (e.day > s.lastDay) s.lastDay = e.day;
      by.set(tag, s);
    }
  }
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const stats: ThemeStat[] = [...by.entries()]
    .map(([tag, s]) => ({ tag, count: s.count, avgMood: avg(s.moods), lastDay: s.lastDay }))
    .sort((a, b) => b.count - a.count || b.lastDay.localeCompare(a.lastDay));

  const insights: Insight[] = [];
  const overall = avg(entries.flatMap((e) => (e.mood ? [e.mood] : [])));
  if (overall !== null) {
    // Only themes with at least two rated days, and a real gap from the usual mood.
    const rated = stats.filter((s) => s.avgMood !== null && (by.get(s.tag)?.moods.length ?? 0) >= 2);
    const lift = rated.filter((s) => s.avgMood! - overall >= 0.5).sort((a, b) => b.avgMood! - a.avgMood!);
    const drag = rated.filter((s) => overall - s.avgMood! >= 0.5).sort((a, b) => a.avgMood! - b.avgMood!);
    if (lift[0]) insights.push({ tone: "up", text: `Days with ${tagLabel(lift[0].tag)} tend to feel better than usual for you.` });
    if (lift[1]) insights.push({ tone: "up", text: `${tagLabel(lift[1].tag)} shows up on your brighter days too.` });
    if (drag[0]) insights.push({ tone: "down", text: `Days with ${tagLabel(drag[0].tag)} tend to feel heavier. Worth noticing what helps on those days.` });
  }
  const recent = entries.slice(0, 7);
  if (recent.length >= 3) {
    const tally = new Map<string, number>();
    for (const e of recent) for (const t of entryTags(e)) tally.set(t, (tally.get(t) ?? 0) + 1);
    const [top] = [...tally.entries()].sort((a, b) => b[1] - a[1]);
    if (top && top[1] >= 2) insights.push({ tone: "info", text: `Lately you've written most about ${tagLabel(top[0])} (${top[1]} of your last ${recent.length} entries).` });
  }
  return { stats, insights };
}

/* ---------------- Reflections ---------------- */

export type ReflectPeriod = "week" | "month";
export const REFLECT_DAYS: Record<ReflectPeriod, number> = { week: 7, month: 30 };
export const REFLECT_MIN_ENTRIES = 2;

export type Reflection = {
  period: ReflectPeriod;
  startDay: string;
  endDay: string;
  entryCount: number;
  headline: string;
  body: string;
  highlights: string[];
  question: string;
  source: "claude" | "stats";
  createdAt: string;
};

type ReflectEntry = { day: string; mood: number | null; title: string; body: string; tags?: string[] };

/** A reflection built only from counts, moods and themes: used when Claude isn't available. Entries are oldest first. */
export function statsReflection(entries: ReflectEntry[], period: ReflectPeriod) {
  const span = period === "week" ? "week" : "month";
  const { stats, insights } = themeInsights([...entries].reverse());
  const top = stats.slice(0, 2).map((s) => tagLabel(s.tag));
  const moods = entries.flatMap((e) => (e.mood ? [e.mood] : []));
  const tally = new Map<number, number>();
  for (const m of moods) tally.set(m, (tally.get(m) ?? 0) + 1);
  const [first, second] = [...tally.entries()].sort((a, b) => b[1] - a[1]);

  const lines = [`You wrote on ${entries.length} of the last ${REFLECT_DAYS[period]} days.`];
  if (first && (!second || first[1] > second[1])) lines.push(`Your mood was most often ${moodOf(first[0])!.label.toLowerCase()}.`);
  else if (first) {
    const lo = moodOf(Math.min(...moods))!.label.toLowerCase();
    const hi = moodOf(Math.max(...moods))!.label.toLowerCase();
    lines.push(`Your mood ranged from ${lo} to ${hi}.`);
  }
  if (moods.length >= 4) {
    const half = Math.floor(moods.length / 2);
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const diff = avg(moods.slice(half)) - avg(moods.slice(0, half));
    if (diff >= 0.5) lines.push(`It lifted as the ${span} went on.`);
    else if (diff <= -0.5) lines.push(`It dipped later in the ${span}, so go gently with yourself.`);
    else lines.push(`It stayed fairly steady throughout.`);
  }
  if (top.length) lines.push(`You wrote most about ${top.join(" and ")}.`);

  return {
    headline: top.length ? `A ${span} of ${top.join(" and ")}` : `Your ${span} in review`,
    body: lines.join(" "),
    highlights: insights.map((i) => i.text).slice(0, 3),
    question: `What's one thing from this ${span} you'd like more of next ${span}?`,
  };
}
