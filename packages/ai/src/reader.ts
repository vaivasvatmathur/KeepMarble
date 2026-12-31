import { FOLLOW_UPS, NOT_COVERED } from "./prompt";

/** Models write [1], [1, 2] or 【1†source】. */
const mark = /[[【]\s*(\d{1,3}(?:\s*,\s*\d{1,3})*)\s*(?:†[^\]】]*)?[\]】]/g;
const LONGEST_MARK = 40;

/**
 * Reads a model's reply as it arrives. Citations that name no real source are removed,
 * and text is held back only while it could still be part of a mark.
 */
export class Reader {
  readonly cited = new Set<number>();
  /** The model said that the sources do not answer the question. */
  notCovered = false;
  private raw = "";
  private held = "";
  private started = false;
  private tail: string | null = null;
  /** Space at the end waits, because a removed mark may follow it. */
  private space = "";

  constructor(private readonly valid: ReadonlySet<number>) {}

  push(delta: string): string {
    this.raw += delta;
    if (this.notCovered) return "";
    if (this.tail !== null) {
      this.tail += delta;
      return "";
    }
    this.held += delta;
    if (!this.started) {
      const text = this.held.trimStart();
      if (NOT_COVERED.startsWith(text.slice(0, NOT_COVERED.length)) && text.length < NOT_COVERED.length) return "";
      if (text.startsWith(NOT_COVERED)) {
        this.notCovered = true;
        return "";
      }
      this.started = true;
      this.held = text;
    }
    const end = this.held.indexOf(FOLLOW_UPS);
    if (end >= 0) {
      this.tail = this.held.slice(end + FOLLOW_UPS.length);
      const out = this.tidy(this.held.slice(0, end));
      this.held = "";
      return out;
    }
    const cut = this.safeLength();
    const out = this.tidy(this.held.slice(0, cut));
    this.held = this.held.slice(cut);
    return out;
  }

  finish(): string {
    if (this.notCovered || this.tail !== null) return "";
    const text = this.held;
    this.held = "";
    if (!this.started && !text.trim()) this.notCovered = true;
    return this.tidy(text);
  }

  get followUps(): string[] {
    return (this.tail ?? "").split("\n").map((l) => l.replace(/^[\s\-*•\d.)]+/, "").replace(mark, "").trim()).filter((l) => l.length > 3 && l.length < 200).slice(0, 3);
  }

  private tidy(text: string): string {
    const all = (this.space + this.clean(text)).replace(/ {2,}/g, " ").replace(/ ([.,;:!?])/g, "$1");
    const out = all.trimEnd();
    this.space = all.slice(out.length);
    return out;
  }
  private clean(text: string): string {
    return text.replace(mark, (_, list: string) =>
      [...new Set(list.split(",").map(Number))].filter((n) => this.valid.has(n)).map((n) => {
        this.cited.add(n);
        return `[${n}]`;
      }).join(""));
  }
  /** Up to an open bracket, trailing space, or a possible start of the follow-up line. */
  private safeLength(): number {
    let cut = this.held.trimEnd().length;
    const open = Math.max(this.held.lastIndexOf("["), this.held.lastIndexOf("【"));
    if (open >= 0 && !/[\]】]/.test(this.held.slice(open)) && this.held.length - open < LONGEST_MARK) cut = Math.min(cut, open);
    for (let n = Math.min(FOLLOW_UPS.length - 1, this.held.length); n > 0; n--) {
      if (this.held.trimEnd().endsWith(FOLLOW_UPS.slice(0, n))) {
        cut = Math.min(cut, this.held.trimEnd().length - n);
        break;
      }
    }
    return cut;
  }
}
