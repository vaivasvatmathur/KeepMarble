import type { PreparedAnswer } from "@/components/ask";
import { toLocal } from "@keepmarble/core";
import type { LocalExpiry, LocalNote, LocalReminder, Marks } from "@/local/db";

const HOUR = 3_600_000;
const topics = {
  Kitchen: { name: "Kitchen", colour: "tangerine" },
  Garden: { name: "Garden", colour: "leaf" },
  Reading: { name: "Reading", colour: "plum" },
  Work: { name: "Work", colour: "cobalt" },
  Music: { name: "Music", colour: "cherry" },
  Ideas: { name: "Ideas", colour: "amber" },
} satisfies Record<string, NonNullable<Marks["topic"]>>;

interface Sample { id: string; topic?: keyof typeof topics; title: string; text: string; pinned?: true; private?: true; dueIn?: number; deleteIn?: number; url?: string }
const samples: Sample[] = [
  { id: "bread", topic: "Kitchen", title: "Rye bread", text: "500 g rye flour, 350 g water, 10 g salt and 100 g starter. Rest it overnight. Bake for 50 minutes at 220 °C.", pinned: true },
  { id: "asha", topic: "Ideas", title: "Gift ideas for Asha", text: "Her birthday is 14 March. She started painting again, so good watercolour paper. Or the small fern she liked at the market.", pinned: true },
  { id: "brake", topic: "Ideas", title: "Squeaky bike brake", text: "Clean the rim with alcohol first. If it still squeaks, sand the pads lightly and turn the front edge in by 1 mm.", dueIn: 0.01 },
  { id: "plumber", topic: "Work", title: "Send the plumber’s invoice", text: "Ask for the receipt too.", dueIn: 0.02 },
  { id: "parking", title: "Parked on level 3, bay 41", text: "Near the blue lift.", deleteIn: 20 },
  { id: "wifi", title: "Guest Wi-Fi at the cabin", text: "Ask Tomas for the new password when we arrive.", private: true },
  { id: "tomato", topic: "Garden", title: "Tomato seedlings", text: "Start indoors in early March. Move outside after the last frost." },
  { id: "fern", topic: "Garden", title: "Fern care", text: "Keep out of direct sun. Water when the top of the soil is dry." },
  { id: "compost", topic: "Garden", title: "Compost mix", text: "Two parts dry leaves to one part kitchen scraps. Turn it every two weeks." },
  { id: "dal", topic: "Kitchen", title: "Red lentil dal", text: "Fry cumin and garlic last, and pour it over at the table." },
  { id: "pickle", topic: "Kitchen", title: "Quick pickled onions", text: "Equal parts vinegar and water, a spoon of sugar. Ready in an hour." },
  { id: "knife", topic: "Kitchen", title: "Sharpen the knives", text: "15 degree angle, coarse stone, then fine." },
  { id: "walk", topic: "Reading", title: "Book: The Living Mountain", text: "Nan Shepherd. Recommended by Priya for the train." },
  { id: "letters", topic: "Reading", title: "Library books due", text: "Two on the shelf by the door." },
  { id: "essay", topic: "Reading", title: "Essay on slow travel", text: "Read before the trip in May." },
  { id: "standup", topic: "Work", title: "Questions for Monday", text: "Who owns the sign-up page? Can we drop the old report?" },
  { id: "talk", topic: "Work", title: "Talk outline", text: "Start with the mistake. Then the fix. Then what I would do now." },
  { id: "desk", topic: "Work", title: "Desk height", text: "72 cm sitting, 108 cm standing." },
  { id: "chords", topic: "Music", title: "Chords to practise", text: "F to C to G without looking. Ten minutes a day." },
  { id: "record", topic: "Music", title: "Record shop on Mill Lane", text: "Open late on Thursdays." },
  { id: "shed", topic: "Ideas", title: "Turn the shed into a studio", text: "Measure the window first. Needs a heater and one good lamp." },
  { id: "swap", topic: "Ideas", title: "Street book swap", text: "Ask the café if we can use the side wall." },
];

export const sampleId = (id: string) => `sample-${id}`;

export function sampleNotes(now: number): LocalNote[] {
  return samples.map((s, i) => {
    const time = new Date(now - (i + 1) * 5 * HOUR).toISOString();
    const marks: Marks = {
      ...(s.topic ? { topic: topics[s.topic] } : {}),
      ...(s.dueIn !== undefined ? { dueAt: new Date(now + s.dueIn * HOUR).toISOString() } : {}),
      ...(s.deleteIn !== undefined ? { deleteAt: new Date(now + s.deleteIn * HOUR).toISOString() } : {}),
    };
    return {
      id: sampleId(s.id), kind: "text", title: s.title, body_json: null, body_text: s.text, url: s.url ?? null,
      is_pinned: Boolean(s.pinned), is_private: Boolean(s.private), created_at: time, updated_at: time, deleted_at: null,
      edit_id: sampleId(`${s.id}-edit`), site_name: null, summary: null, marks,
    };
  });
}

/** The same dates as in the marks, where the app keeps them, so they can be changed in the demo. */
export function sampleTimes(notes: readonly LocalNote[], timezone: string): { reminders: LocalReminder[]; expiries: LocalExpiry[] } {
  return {
    reminders: notes.flatMap(({ id, marks }) => marks?.dueAt ? [{
      noteId: id, id: `${id}-reminder`, local_time: toLocal(Date.parse(marks.dueAt), timezone), timezone, rrule: null,
      next_at: marks.dueAt, snooze_at: null, fired_at: null, urgent: false, nudge: false,
    }] : []),
    expiries: notes.flatMap(({ id, marks }) => marks?.deleteAt ? [{ noteId: id, mode: "on_date" as const, delete_at: marks.deleteAt, unused_days: null, permanent: false, warned_at: null }] : []),
  };
}

export const preparedAnswers: PreparedAnswer[] = [
  { question: "What do I need for the rye bread?", sources: [sampleId("bread")],
    answer: "Rye flour (500 g), water (350 g), salt (10 g) and starter (100 g). It rests overnight, so start the day before. [1]" },
  { question: "What could I give Asha?", sources: [sampleId("asha"), sampleId("fern")],
    answer: "Watercolour paper, because she is painting again, or the small fern she liked. Her birthday is 14 March. [1] If you choose the fern, tell her to keep it out of direct sun. [2]" },
  { question: "How do I stop the bike brake squeaking?", sources: [sampleId("brake")],
    answer: "Clean the rim with alcohol. If that does not help, sand the pads lightly and turn their front edge in by 1 mm. [1]" },
];
