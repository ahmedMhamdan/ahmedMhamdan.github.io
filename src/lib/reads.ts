// The long reads (src/content/reads/), in a language (Ahmed, 2026-12-08). An Arabic read is its English file with the
// words of src/content/ar/reads/ laid over it: the station, the key and the facts' links from the first, every word
// and the body from the second. The build fails when a read has no Arabic version, or one that does not match.
import { getCollection, type CollectionEntry } from 'astro:content';
import type { Lang } from './i18n';

export type Read = CollectionEntry<'reads'>;

let arabicReads: Promise<Read[]> | undefined;

/** Every long read, in a language. */
export async function getReads(lang: Lang = 'en'): Promise<Read[]> {
  const english = await getCollection('reads');
  if (lang === 'en') return english;
  arabicReads ??= (async () => {
    const words = new Map((await getCollection('readsAr')).map((a) => [a.id, a]));
    for (const id of words.keys())
      if (!english.some((r) => r.id === id)) throw new Error(`Arabic read "${id}" has no English read of the same name.`);
    return english.map((r) => {
      const ar = words.get(r.id);
      if (!ar) throw new Error(`Read "${r.id}" has no Arabic version (src/content/ar/reads/${r.id}.md).`);
      const e = r.data;
      const a = ar.data;
      if (a.facts.length !== e.facts.length)
        throw new Error(`Arabic read "${r.id}": facts has ${a.facts.length} entries, the English ${e.facts.length}.`);
      if (!e.station && !a.name) throw new Error(`Arabic read "${r.id}": a read with no station needs a name for the LCD.`);
      if (!!e.checked !== !!a.checked) throw new Error(`Arabic read "${r.id}": checked only where the English read has it.`);
      return {
        ...r,
        body: ar.body,
        rendered: ar.rendered,
        filePath: ar.filePath,
        data: {
          ...e,
          name: a.name,
          title: a.title,
          kicker: a.kicker,
          lede: a.lede,
          description: a.description,
          facts: e.facts.map((f, i) => ({ ...f, label: a.facts[i].label, value: a.facts[i].value ?? f.value })),
          checked: a.checked,
          placeholder: e.placeholder || a.placeholder,
        },
      };
    });
  })();
  return arabicReads;
}

/** A read's address in a language: /manual/, /ar/manual/. */
export const readPath = (id: string, lang: Lang = 'en') => `${lang === 'ar' ? '/ar' : ''}/${id}/`;
