import { readCapture } from "@keepmarble/core";
import { glass } from "@keepmarble/ui";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { rows, syncWords, type Options, type Row, type View } from "./view";

const app = document.querySelector<HTMLElement>("#app")!, said = document.querySelector<HTMLElement>("#said")!;
let view: View, page: "notes" | "settings" = "notes", code = "", words = "", secret = false;
/** Private notes that were pressed. Forgotten when the widget starts again. */
const opened = new Set<string>();

/** Makes an element. Text is always set as text, so a note can never become part of the page's code. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Omit<HTMLElementTagNameMap[K], "style">> & { style?: string; data?: Record<string, string>; aria?: Record<string, string> } = {}, ...inside: (Node | string | null)[]): HTMLElementTagNameMap[K] {
  const { style, data, aria, ...rest } = props, e = Object.assign(document.createElement(tag), rest);
  if (style) e.style.cssText = style;
  Object.assign(e.dataset, data);
  for (const [k, v] of Object.entries(aria ?? {})) e.setAttribute(`aria-${k}`, v);
  e.append(...inside.filter((x) => x !== null));
  return e;
}
let quiet = 0;
const say = (text: string) => { said.textContent = text; clearTimeout(quiet); if (text) quiet = window.setTimeout(() => { said.textContent = ""; }, 6000); };
async function run(name: string, args: Record<string, unknown> = {}, done = ""): Promise<boolean> {
  try {
    await invoke(name, args);
    say(done);
    return true;
  } catch (error) {
    say(String(error));
    return false;
  } finally {
    await refresh();
  }
}
const set = (change: Partial<Options>) => run("set_options", { options: { ...view.saved.options, ...change } });

const colours = Object.values(glass);
const marble = (id: string, isPrivate: boolean) => {
  let sum = 0;
  for (const c of id) sum = (sum * 31 + c.charCodeAt(0)) >>> 0;
  return el("span", { className: "marble", style: `--glass: ${isPrivate ? "#9FB8B2" : colours[sum % colours.length]}`, aria: { hidden: "true" } });
};

function item(r: Row): HTMLElement {
  const covered = r.isPrivate && !opened.has(r.id);
  const open = el("button", { className: "note", type: "button", data: { key: `note-${r.id}` }, onclick: () => {
    if (covered) { opened.add(r.id); draw(); } else if (!r.unsent) void run("open_web", { note: r.id });
  } }, marble(r.id, r.isPrivate), el("span", { className: "words" },
    el("strong", {}, covered ? "Private note" : r.name),
    covered ? el("small", {}, "Press to show it") : r.text ? el("small", {}, r.text) : null,
    r.unsent ? el("small", {}, "Waits to be sent") : null, r.due ? el("small", { className: r.ringing ? "due now" : "due" }, r.ringing ? "Reminder: now" : `Reminder: ${r.due}`) : null));
  const name = covered ? "private note" : r.name;
  const reply = (text: string, minutes: number | null) => el("button", { className: "small", type: "button", ariaLabel: `${text}: ${name}`, data: { key: `${text}-${r.id}` },
    onclick: () => void run("answer", { ...r.ringing, minutes }, minutes ? "I will ring again in 10 minutes." : "Done.") }, text);
  return el("li", {}, open, r.ringing ? el("div", { className: "replies" }, reply("Done", null), reply("In 10 minutes", 10)) : null);
}

function notesPage(): Node[] {
  const { options, copy } = view.saved, list = rows(view);
  const tab = (show: Options["show"], text: string, topic: string | null = null) => {
    const on = options.show === show && (show !== "topic" || options.topic === topic);
    return el("option", { value: show === "topic" ? `topic:${topic}` : show, selected: on }, text);
  };
  const box = el("textarea", { rows: 1, value: words, placeholder: "Write a thought or paste a link", ariaLabel: "Save a thought or a link", data: { key: "box" },
    oninput: (e) => { words = (e.target as HTMLTextAreaElement).value; },
    onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } } });
  const form = el("form", { className: "capture", onsubmit: (e: SubmitEvent) => {
    e.preventDefault();
    const content = readCapture(words);
    if (!content) return say("Write something first.");
    void run("keep", { noteId: crypto.randomUUID(), editId: crypto.randomUUID(), content: { ...content, is_private: secret } }, "Saved.").then((ok) => { if (ok) { words = ""; secret = false; draw(); } });
  } }, box, el("div", { className: "row" }, el("label", { className: "tick" }, el("input", { type: "checkbox", checked: secret, data: { key: "secret" }, onchange: (e) => { secret = (e.target as HTMLInputElement).checked; } }), "Private"), el("button", { className: "main", data: { key: "save" } }, "Save")));
  const empty = { pins: "Nothing is pinned. Pin a note on the website and it shows here.", today: "Nothing is due today.", topic: "This topic has no notes yet." }[options.show];
  return [
    el("label", { className: "choose" }, el("span", { className: "hidden" }, "Show"), el("select", { data: { key: "show" }, onchange: (e) => {
      const value = (e.target as HTMLSelectElement).value, topic = value.startsWith("topic:") ? value.slice(6) : null;
      void set({ show: topic ? "topic" : (value as "pins" | "today"), topic });
    } }, tab("pins", "Pins"), tab("today", "Today"), ...copy.topics.map((t) => tab("topic", t.name, t.id)))),
    list.length ? el("ul", { className: "notes", ariaLabel: "Notes" }, ...list.map(item)) : el("p", { className: "empty" }, empty),
    form,
  ];
}

function settingsPage(): Node[] {
  const o = view.saved.options;
  const pick = (label: string, key: "size" | "theme", values: Record<string, string>) => el("label", {}, label, el("select", { data: { key }, onchange: (e) => void set({ [key]: (e.target as HTMLSelectElement).value }) },
    ...Object.entries(values).map(([value, text]) => el("option", { value, selected: o[key] === value }, text))));
  const keys = (label: string, key: "capture_keys" | "show_keys") => el("label", {}, label, el("input", { value: o[key], spellcheck: false, data: { key }, onchange: (e) => void set({ [key]: (e.target as HTMLInputElement).value.trim() }).then((ok) => { if (ok) say("Shortcut saved."); }) }));
  const tick = (label: string, key: string, checked: boolean, change: (on: boolean) => void) => el("label", { className: "tick" }, el("input", { type: "checkbox", checked, data: { key }, onchange: (e) => change((e.target as HTMLInputElement).checked) }), label);
  return [el("div", { className: "settings" },
    el("h2", {}, "Widget settings"),
    pick("Size", "size", { small: "Small", medium: "Medium", large: "Large" }), pick("Colours", "theme", { system: "Same as the system", light: "Light", dark: "Dark" }),
    el("label", {}, `Background: ${o.opacity}% solid`, el("input", { type: "range", min: "60", max: "100", step: "5", value: String(o.opacity), data: { key: "opacity" }, onchange: (e) => void set({ opacity: Number((e.target as HTMLInputElement).value) }) })),
    tick("Lock its place", "locked", o.locked, (locked) => void set({ locked })),
    tick("Start when I sign in to this computer", "start", view.autostart, (on) => void run("set_autostart", { on })),
    keys("Shortcut to write a note", "capture_keys"), keys("Shortcut to bring the widget back", "show_keys"),
    el("p", {}, "Closing the Keepmarble window keeps this widget and its reminders. To stop both, choose Quit in the tray."),
    el("button", { type: "button", data: { key: "leave" }, onclick: (e) => {
      const b = e.currentTarget as HTMLButtonElement;
      if (b.dataset.sure) return void run("disconnect", {}, "Disconnected. Nothing of yours is left on this computer.").then(() => { page = "notes"; opened.clear(); draw(); });
      b.dataset.sure = "yes";
      b.textContent = view.saved.waiting.length ? "Notes not sent yet will be lost. Disconnect?" : "Press again to disconnect";
    } }, "Disconnect this computer"))];
}

function setupPage(): Node[] {
  if (view.link === "waiting") return [el("div", { className: "settings" }, el("h2", {}, "Now say yes on the website"), el("p", {}, "Keepmarble on the web asks if this computer may connect. This widget fills itself after that."),
    el("button", { type: "button", data: { key: "stop" }, onclick: () => void run("disconnect") }, "Start again"))];
  return [el("form", { className: "settings", onsubmit: (e: SubmitEvent) => {
    e.preventDefault();
    say("Connecting");
    void run("connect", { code }).then((ok) => { if (ok) code = ""; });
  } }, el("h2", {}, "Connect this computer"),
    el("p", {}, `On ${new URL(view.site).host}, open Settings and choose Connect a computer. Type the code you see there.`),
    el("label", {}, "Code", el("input", { value: code, autocomplete: "off", spellcheck: false, required: true, maxLength: 12, className: "code", data: { key: "code" }, oninput: (e) => { code = (e.target as HTMLInputElement).value; } })),
    el("button", { className: "main", data: { key: "connect" } }, "Connect"),
    el("label", { className: "tick" }, el("input", { type: "checkbox", checked: view.autostart, data: { key: "start" }, onchange: (e) => void run("set_autostart", { on: (e.target as HTMLInputElement).checked }) }), "Start when I sign in to this computer"),
    el("p", {}, "Closing the Keepmarble window keeps this widget. Quit in the tray stops everything."))];
}

function draw(): void {
  const { options } = view.saved, active = document.activeElement as HTMLInputElement | null, key = active?.dataset.key;
  const spot = active instanceof HTMLTextAreaElement || (active instanceof HTMLInputElement && active.type === "text") ? [active.selectionStart, active.selectionEnd] : null;
  const scroll = document.querySelector(".notes")?.scrollTop ?? 0;
  document.documentElement.dataset.theme = options.theme;
  document.documentElement.style.setProperty("--solid", `${options.opacity}%`);
  const connected = view.link === "connected";
  const bar = el("header", {}, el("h1", {}, "Keepmarble"),
    connected ? el("button", { className: "small", type: "button", data: { key: "page" }, onclick: () => { page = page === "notes" ? "settings" : "notes"; draw(); } }, page === "notes" ? "Settings" : "Back") : null,
    el("button", { className: "small", type: "button", data: { key: "web" }, onclick: () => void run("open_web") }, "Open"));
  // The bar moves the window, unless its place is locked.
  if (!options.locked) for (const part of [bar, bar.firstElementChild!]) part.setAttribute("data-tauri-drag-region", "");
  app.replaceChildren(bar, ...(!connected ? setupPage() : page === "settings" ? settingsPage() : notesPage()), ...(connected || view.problem ? [el("footer", {}, connected ? syncWords(view) : view.problem === "offline" ? "Offline" : view.problem ?? "")] : []));
  document.querySelector(".notes")?.scrollTo(0, scroll);
  // Drawing again must not take the focus or the cursor from someone who is typing.
  const same = key && [...app.querySelectorAll<HTMLInputElement>("[data-key]")].find((e) => e.dataset.key === key);
  if (same) {
    same.focus({ preventScroll: true });
    if (spot && "setSelectionRange" in same) same.setSelectionRange(spot[0]!, spot[1]!);
  }
}
async function refresh(): Promise<void> {
  const next = await invoke<View>("look");
  // Nothing on screen changed: leave it alone, so a resting widget does no work.
  const same = (v?: View) => v && JSON.stringify([v.link, v.saved, v.autostart, v.link === "connected" ? syncWords(v) : v.problem, rows(v)]);
  const changed = same(view) !== same(next);
  view = next;
  if (changed) draw();
}
await listen("changed", () => void refresh());
await listen("capture", () => { page = "notes"; draw(); app.querySelector<HTMLElement>("textarea")?.focus(); });
await refresh();
