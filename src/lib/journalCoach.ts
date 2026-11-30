import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { COACH_TOPICS, THEME_KEYS, moodOf, normalizeTags, type CoachTopic, type CoachTurn } from "@/lib/journal";

/**
 * The guided journal ("Talk it through"). Code decides the order of topics; Claude
 * only phrases each question, may ask one follow-up per topic, and writes the
 * wrap-up (summary, title, mood, tags, advice). It also writes the week / month
 * reflections. When ANTHROPIC_API_KEY is unset or a call fails, callers fall back to
 * the scripted questions and stats-only text.
 */

const MODEL = "claude-opus-5-5";

function client(timeout: number) {
  return process.env.ANTHROPIC_API_KEY ? new Anthropic({ timeout, maxRetries: 1 }) : null;
}

const PERSONA =
  "You are Steady's journaling companion: warm, curious and brief, like a thoughtful friend. " +
  "You help someone reflect on their day by asking one question at a time. " +
  "Never diagnose, lecture or use therapy jargon. Plain language, no emoji.";

function transcript(turns: CoachTurn[]) {
  if (!turns.length) return "(nothing yet)";
  return turns
    .map((t) => `Q (${t.topic}): ${t.question}\nA: ${t.answer.trim() || "(skipped)"}`)
    .join("\n\n");
}

async function structured<T>(
  system: string,
  user: string,
  schema: Record<string, unknown>,
  maxTokens: number,
  { effort = "low", timeout = 20_000 }: { effort?: "low" | "medium"; timeout?: number } = {},
): Promise<T | null> {
  const c = client(timeout);
  if (!c) return null;
  try {
    const res = await c.beta.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort, format: { type: "json_schema", schema } },
      system,
      messages: [{ role: "user", content: user }],
    });
    if (res.stop_reason !== "end_turn") return null;
    const text = res.content.find((b) => b.type === "text");
    return text && text.type === "text" ? (JSON.parse(text.text) as T) : null;
  } catch (e) {
    console.error("journal coach:", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
    return null;
  }
}

/** Next question: either one follow-up on the last answer, or an opener for `topic`. */
export async function coachQuestion(input: {
  turns: CoachTurn[];
  topic: CoachTopic;
  mayFollowUp: boolean;
  photoCount: number;
}): Promise<{ question: string; followUp: boolean } | null> {
  const t = COACH_TOPICS.find((x) => x.key === input.topic)!;
  const last = input.turns.at(-1);
  const out = await structured<{ follow_up: boolean; question: string }>(
    `${PERSONA}\n\nReply with JSON only. "question" is one question, under 30 words, ending in "?".`,
    [
      `Conversation so far:\n${transcript(input.turns)}`,
      input.mayFollowUp && last?.answer.trim()
        ? `You may ask ONE follow-up about the last answer if it would genuinely help them go deeper (something specific they mentioned, a feeling they hinted at). Set follow_up true if you do. If the answer was short, closed or complete, set follow_up false and move on instead.`
        : `Do not ask a follow-up; set follow_up false.`,
      `If moving on, the next topic is "${t.key}": ${t.goal} A plain version would be: "${t.question}". ` +
        `Phrase it naturally and, where it fits, connect it to something they already said.` +
        (t.key === "photos" ? ` They have ${input.photoCount} photo(s) on today's entry so far.` : ""),
    ].join("\n\n"),
    {
      type: "object",
      properties: { follow_up: { type: "boolean" }, question: { type: "string" } },
      required: ["follow_up", "question"],
      additionalProperties: false,
    },
    600,
  );
  const q = out?.question?.replace(/\s+/g, " ").trim();
  if (!q || q.length > 240) return null;
  return { question: q, followUp: Boolean(out!.follow_up && input.mayFollowUp) };
}

/** Summary entry, title, mood, theme tags and (if they asked for any) advice once the questions are done. */
export async function coachWrapUp(
  turns: CoachTurn[],
): Promise<{ summary: string; title: string; mood: number | null; tags: string[]; advice: string } | null> {
  const wantsAdvice = turns.some((t) => t.topic === "advice" && t.answer.trim());
  const out = await structured<{ summary: string; title: string; mood: number; tags: string[]; advice: string }>(
    `${PERSONA}\n\nReply with JSON only.`,
    [
      `Here is today's journal conversation:\n${transcript(turns)}`,
      `"summary": today's journal entry, written as if they wrote it themselves: first person, warm and plain, in their own words where possible. ` +
        `Summarize only what they said. Do not invent events, feelings, people or conclusions, and do not add advice. ` +
        `Leave out skipped questions and do not mention the questions, this conversation or Steady. ` +
        `Short paragraphs separated by a blank line, roughly as long as what they shared and never more than 250 words. ` +
        `If they added photos without describing them, you may say they added photos.`,
      `"title": a short, specific title for this entry (2–6 words, no quotes, no date).`,
      `"mood": how they seem to feel overall, 1 = sad, 2 = anxious, 3 = neutral, 4 = happy, 5 = grateful. Use 0 if unclear.`,
      `"tags": the 1–4 themes from the list that best describe what they wrote about, most important first.`,
      wantsAdvice
        ? `"advice": they asked for advice. Answer what they asked, using what they shared today. Be kind, practical and specific: 2–4 short paragraphs, at most 160 words, with one small next step they could take tomorrow. If it touches on self-harm or a crisis, gently encourage them to reach out to someone they trust or a local crisis line.`
        : `"advice": empty string.`,
    ].join("\n\n"),
    {
      type: "object",
      properties: {
        summary: { type: "string" },
        title: { type: "string" },
        mood: { type: "integer" },
        tags: { type: "array", items: { type: "string", enum: THEME_KEYS } },
        advice: { type: "string" },
      },
      required: ["summary", "title", "mood", "tags", "advice"],
      additionalProperties: false,
    },
    4000,
  );
  if (!out?.summary?.trim()) return null;
  const mood = Number.isInteger(out.mood) && out.mood >= 1 && out.mood <= 5 ? out.mood : null;
  return {
    summary: out.summary.trim().slice(0, 4000),
    title: (out.title ?? "").trim().slice(0, 80),
    mood,
    tags: normalizeTags(out.tags).filter((t) => (THEME_KEYS as string[]).includes(t)).slice(0, 4),
    advice: wantsAdvice ? (out.advice ?? "").trim().slice(0, 2000) : "",
  };
}

/** "Reflect on my week / month": reads the period's entries (oldest first) and writes a reflection. */
export async function coachReflection(
  entries: { day: string; mood: number | null; title: string; body: string; tags: string[] }[],
  period: "week" | "month",
): Promise<{ headline: string; body: string; highlights: string[]; question: string } | null> {
  const listed = entries
    .map((e) => {
      const mood = moodOf(e.mood)?.label ?? "not set";
      const tags = e.tags.length ? e.tags.join(", ") : "none";
      return `## ${e.day} (mood: ${mood}; tags: ${tags})${e.title ? `\n${e.title}` : ""}\n${e.body.trim().slice(0, 3000) || "(no writing)"}`;
    })
    .join("\n\n");
  const out = await structured<{ headline: string; reflection: string; highlights: string[]; question: string }>(
    `You are Steady's journaling companion: warm, perceptive and plain-spoken, like a thoughtful friend who has read their journal with permission. ` +
      `Never diagnose, lecture or use therapy jargon. No emoji. Reply with JSON only.`,
    [
      `Here are their journal entries from the past ${period} (${entries.length} entries, oldest first):\n\n${listed}`,
      `Write a reflection on their ${period}, speaking to them as "you".`,
      `"headline": 3–8 words that capture the ${period}.`,
      `"reflection": 2–3 short paragraphs separated by a blank line, at most 220 words. Notice what happened, how they felt and how that changed, ` +
        `and patterns between what they did and how they felt. Mention specific moments, briefly quoting their own words where it helps. ` +
        `Acknowledge what was hard and notice what went well. Base everything on the entries: do not invent events or feelings, ` +
        `and say less rather than guess when entries are thin.`,
      `"highlights": 2–4 short observations (each under 20 words), such as a recurring theme, something that lifted their mood, or a small win.`,
      `"question": one gentle question for them to carry into next ${period}.`,
      `If the entries mention self-harm or a crisis, gently encourage reaching out to someone they trust or a local crisis line.`,
    ].join("\n\n"),
    {
      type: "object",
      properties: {
        headline: { type: "string" },
        reflection: { type: "string" },
        highlights: { type: "array", items: { type: "string" } },
        question: { type: "string" },
      },
      required: ["headline", "reflection", "highlights", "question"],
      additionalProperties: false,
    },
    4000,
    { effort: "medium", timeout: 60_000 },
  );
  if (!out?.reflection?.trim()) return null;
  return {
    headline: out.headline.trim().slice(0, 80),
    body: out.reflection.trim().slice(0, 3000),
    highlights: (out.highlights ?? []).map((h) => h.trim()).filter(Boolean).slice(0, 4),
    question: (out.question ?? "").trim().slice(0, 240),
  };
}
