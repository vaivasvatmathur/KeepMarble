/** Small warm sentences. True ones: they only say what the numbers say. */
export function greeting(now: number, name: string): string {
  const hour = new Date(now).getHours();
  const hello = hour < 5 ? "Still up" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return name ? `${hello}, ${name}` : hello;
}

export function weekLine(total: number, week: number): string {
  if (!total) return "Start with whatever is on your mind. It doesn’t have to be tidy.";
  if (!week) return "Nothing new this week, and that’s fine. Everything is where you left it.";
  return week === 1 ? "You kept one thing this week." : `You kept ${week} things this week.`;
}

const firsts: Record<number, string> = {
  1: "Kept. That’s one less thing to carry around.",
  10: "Kept. That’s ten now. This is becoming yours.",
  25: "Kept. Twenty-five things you don’t have to remember.",
  50: "Kept. Fifty, and every one is findable.",
  100: "Kept. A hundred, and not one marble lost.",
  250: "Kept. Two hundred and fifty. Your memory has good company.",
};
export const afterSaving = (total: number, week: number) => firsts[total] ?? (week > 1 ? `Kept. ${week} this week.` : "Kept.");

const prompts = [
  "What do you want to remember about today?", "What did you learn that surprised you?", "What made you smile today?",
  "What is taking up room in your head?", "Who should you call this week?", "What would make tomorrow easier?",
  "What did someone say that stayed with you?", "What have you been putting off?", "What are you looking forward to?",
  "What worked better than you expected?", "What do you want to try next?", "What would you tell yourself last week?",
  "Which idea keeps coming back?", "What are you thankful for, however small?",
];
export const promptFor = (day: number) => prompts[day % prompts.length]!;

/** Whole days since 1970, by the clock on the wall here. */
export function dayNumber(now: number): number {
  const d = new Date(now);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}
/** Midnights here: the start of each of the last seven days, then the end of today. */
export const weekBounds = (now: number) => {
  const d = new Date(now);
  return Array.from({ length: 8 }, (_, i) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - 6 + i).getTime());
};
