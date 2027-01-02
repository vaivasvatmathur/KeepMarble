import { Contents } from "./contents";

const idOf = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, "-");
/** A long page of short parts, with its contents beside it on a wide screen. */
export function Parts({ parts }: { parts: readonly (readonly [name: string, text: string])[] }) {
  return (
    <div className="grid grid-cols-1 gap-x-20 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <div className="lg:sticky lg:top-28 lg:self-start"><Contents parts={parts.map(([name]) => ({ id: idOf(name), name }))} /></div>
      <div className="max-w-2xl">
        {parts.map(([name, text]) => (
          <section key={name} id={idOf(name)} aria-labelledby={`${idOf(name)}-title`} className="scroll-mt-28 border-t border-line py-8 first:border-t-0 first:pt-0 md:py-10">
            <h2 id={`${idOf(name)}-title`} className="text-3xl">{name}</h2><p className="mt-3 text-lg leading-relaxed text-quiet">{text}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
