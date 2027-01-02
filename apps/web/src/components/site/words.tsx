import type { CSSProperties } from "react";

/** Each word rises out of its line, one after the other, once. */
export const RisingWords = ({ lines }: { lines: readonly string[] }) => {
  let n = 0;
  return lines.map((line, i) => (
    <span key={line} className="md:block">
      {line.split(" ").map((word) => <span key={word}><span className="rising"><span style={{ "--n": n++ } as CSSProperties}>{word}</span></span>{" "}</span>)}
      {i < lines.length - 1 && " "}
    </span>
  ));
};

/** The words darken as they are read: both colours are easy to read, so nothing is hidden before. */
export function ReadingWords({ text }: { text: string }) {
  const words = text.split(" ");
  return words.map((word, i) => <span key={i} className="reading" style={{ "--at": i / words.length } as CSSProperties}>{word} </span>);
}
