const personal = /\b(my|mine|our|ours|me|i|we|us|i'm|i've|we're|please|did|do|does|have|had|say|said|wrote|write|saved?|notes?)\b/gi;
/** A short, general query made from the question alone. Note text is never part of it. */
export function suggestQuery(question: string): string {
  const kept = question.replace(/[’]/g, "'").replace(personal, " ").replace(/[?!.,;:"]+/g, " ").replace(/\s+/g, " ").trim();
  return (kept || question.trim()).slice(0, 120);
}
