import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { BAND_IDS, SCENES, bandRange } from './lib/dial';

// Panel layouts from the reference mock (docs/design/direction.md, "Panel layouts").
//   about    portrait + heading, lede, facts, actions
//   gallery  heading + grid of photos with captions
//   case     optional image (with screenshots under it, from `gallery`) + heading, lede, actions, text, facts (meta row)
//   list     optional image + heading, body text and optional labelled rows (facts), each maybe a link
//   covers   heading, lede, actions and pictures shown whole, at their own shapes, in rows of one height
//   contact  heading + one large link row per way to reach Ahmed (facts)
//   story    heading, lede and chapters along a signal line: a year in LED cells, a label, text, a photo
//   projects heading, lede and pieces of work side by side (projects): status, title, text, facts, a link
//   signal   the hidden station: its line in Morse code (morse) decoded letter by letter into LED cells, and a lede
export const LAYOUTS = ['about', 'gallery', 'case', 'list', 'contact', 'story', 'covers', 'projects', 'signal'] as const;

// One Markdown file per station: src/content/stations/<band>/<slug>.md
// The entry id (e.g. "me/about") is also the page URL (/me/about/). A band with one station may serve it at
// the band's own URL with a `slug` in its frontmatter (`slug: contact` is /contact/).
const stations = defineCollection({
  loader: glob({ base: './src/content/stations', pattern: '**/*.md' }),
  schema: ({ image }) =>
    z
      .object({
        band: z.enum(BAND_IDS),
        // Label shown in the LCD's dot-matrix cells: at most 9 cells, capitals, digits and spaces only.
        key: z.string().max(9).regex(/^[A-Z0-9 ]+$/),
        freq: z.number().min(88).max(108),
        title: z.string(),
        /** Set by the Arabic version only (src/lib/stations.ts): the station's name where English uses its key. */
        name: z.string().optional(),
        layout: z.enum(LAYOUTS),
        kicker: z.string().optional(),
        /** ME band only: the words the LED wall scrolls while the station is tuned (default: the site name). */
        wall: z.string().max(40).optional(),
        // Words may be links: "[hire me](contact)" tunes to a station, any other target opens a new tab.
        lede: z.string().optional(),
        // Small amber tag after the heading, for example "DRAFT LIST".
        tag: z.string().optional(),
        image: image().optional(),
        imageAlt: z.string().optional(),
        /** With a caption, the image opens large when pressed (case layout), with the caption under it. */
        imageCaption: z.string().optional(),
        /** The LED wall's picture while the station is tuned, when it should not be `image` (case layout). */
        billboard: image().optional(),
        /** A logo on a transparent ground: the LED wall shows it whole, lit where it is drawn. */
        logo: image().optional(),
        /** The wall's picture rolls (Ahmed, 2026-12-07): it slides down into place, holds, slides on down out of the
         *  wall and comes round again, instead of standing still (ELANCER, JAWLA). Not for a logo. */
        roll: z.boolean().default(false),
        /** The LED wall plays this scene while the station is tuned, in place of a billboard or the band's animation. */
        scene: z.enum(SCENES).optional(),
        /** Not printed on the dial (Ahmed, 2026-12-07): seek passes it by and the sitemap leaves it out; turning the
         *  knob, dragging the dial or the arrow keys on the knob find it. */
        hidden: z.boolean().default(false),
        /** The line the station sends in Morse code (the signal layout, the morse scene): capitals, digits, spaces. */
        morse: z.string().max(24).regex(/^[A-Z0-9 ]+$/).optional(),
        /** Set by the Arabic version only: the line's words in Arabic, for screen readers (the cells keep Morse's letters). */
        morseWords: z.string().optional(),
        // An image belongs here but has not been supplied: renders an empty, marked frame.
        imagePending: z.boolean().default(false),
        // Contact stations link out; other stations may link to source or a live demo.
        href: z.string().optional(),
        // Label/value pairs: the facts list (about), the meta row (case), the rows (list) or the ways to reach
        // Ahmed (contact). With `href`, a list or contact row is a link (one out of the site opens a new tab).
        facts: z.array(z.object({ label: z.string(), value: z.string(), href: z.url().optional() })).default([]),
        // Buttons. `to` is a station id ("contact", "work/elancer"), `href` an external URL or a page of the site
        // that is not a station, such as a long read ("/work/elancer/security/"); either opens a new tab.
        // With neither, the button shows disabled (not available yet).
        actions: z
          .array(
            z.object({
              label: z.string(),
              to: z.string().optional(),
              href: z.union([z.url(), z.string().startsWith('/')]).optional(),
              primary: z.boolean().default(false),
            }),
          )
          .default([]),
        // Chapters for the story layout, oldest first. `when` fills four LED cells: a year, NOW or NEXT. The
        // NOW chapter's line runs on dashed to NEXT, whose dot is hollow: it has not happened yet.
        chapters: z
          .array(
            z.object({
              when: z.string().max(4).regex(/^[A-Z0-9 -]+$/),
              /** Set by the Arabic version only: a `when` in words (HOME, NOW, NEXT) in Arabic, lit in dots. */
              whenWords: z.string().optional(),
              title: z.string(),
              text: z.string(),
              image: image().optional(),
              alt: z.string().optional(),
            }),
          )
          .default([]),
        // Pieces of work for the projects layout, side by side when there is room. `done` lights the status
        // dot (finished); without it the dot is hollow (in progress). The link opens a new tab.
        projects: z
          .array(
            z.object({
              status: z.string(),
              done: z.boolean().default(false),
              title: z.string(),
              /** A long formal title, under the short one. */
              formal: z.string().optional(),
              text: z.string(),
              facts: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
              link: z.object({ label: z.string(), href: z.string() }).optional(),
            }),
          )
          .default([]),
        // Photos for the gallery layout, pictures for the covers layout, or the screenshots under a case
        // study's image. An entry without an image is a marked empty frame.
        gallery: z
          .array(z.object({ image: image().optional(), alt: z.string().optional(), caption: z.string() }))
          .default([]),
        // Anything not yet supplied or confirmed by Ahmed. Placeholders render visibly marked.
        placeholder: z.boolean().default(false),
      })
      .superRefine((s, ctx) => {
        const { lo, hi } = bandRange(s.band);
        if (s.freq <= lo || s.freq >= hi) {
          ctx.addIssue({ code: 'custom', message: `${s.freq} MHz is outside the ${s.band} band (${lo}–${hi}).` });
        }
        if (s.wall && s.band !== 'me') {
          ctx.addIssue({ code: 'custom', message: 'wall is for ME stations only (the other bands have their own animations).' });
        }
        if (s.image && !s.imageAlt) {
          ctx.addIssue({ code: 'custom', message: 'imageAlt is required when image is set.' });
        }
        if (s.imageCaption && !s.image) {
          ctx.addIssue({ code: 'custom', message: 'imageCaption needs an image.' });
        }
        if (s.scene && (s.billboard || s.logo)) {
          ctx.addIssue({ code: 'custom', message: 'a scene replaces the billboard: use one or the other.' });
        }
        if ((s.layout === 'signal' || s.scene === 'morse') && !s.morse?.trim()) {
          ctx.addIssue({ code: 'custom', message: 'the signal layout and the morse scene need a morse line.' });
        }
        if (s.roll && (s.logo || s.scene)) {
          ctx.addIssue({ code: 'custom', message: 'roll moves a picture: not for a logo or a scene.' });
        }
        if (s.billboard && s.logo) {
          ctx.addIssue({ code: 'custom', message: 'use either billboard or logo, not both.' });
        }
        if (s.imagePending && (s.image || !s.placeholder)) {
          ctx.addIssue({ code: 'custom', message: 'imagePending needs placeholder: true and no image.' });
        }
        s.actions.forEach((a, i) => {
          if (a.to && a.href) ctx.addIssue({ code: 'custom', message: `actions[${i}]: use either to or href, not both.` });
        });
        if (s.layout === 'covers' && !s.gallery.length) {
          ctx.addIssue({ code: 'custom', message: 'the covers layout needs pictures in gallery.' });
        }
        if (s.layout === 'projects' && !s.projects.length) {
          ctx.addIssue({ code: 'custom', message: 'the projects layout needs projects.' });
        }
        if (s.layout === 'story' && !s.chapters.length) {
          ctx.addIssue({ code: 'custom', message: 'the story layout needs chapters.' });
        }
        s.chapters.forEach((c, i) => {
          if (c.image && !c.alt) ctx.addIssue({ code: 'custom', message: `chapters[${i}]: alt is required with an image.` });
        });
        s.gallery.forEach((g, i) => {
          if (g.image && !g.alt) ctx.addIssue({ code: 'custom', message: `gallery[${i}]: alt is required with an image.` });
          if (!g.image && !s.placeholder)
            ctx.addIssue({ code: 'custom', message: `gallery[${i}] has no image; the station must be placeholder: true.` });
        });
      }),
});

// Long reads outside the dial (Ahmed, 2026-12-07): the Elancer security case study and the radio's manual. Each is
// its own page, opened in a new tab from where it is linked, so the radio keeps playing in the first one. The entry
// id is its URL: src/content/reads/work/elancer/security.md is /work/elancer/security/. Each has an Arabic version
// under /ar/ since 2026-12-08 (readsAr below).
const reads = defineCollection({
  loader: glob({ base: './src/content/reads', pattern: '**/*.md' }),
  schema: z
    .object({
      title: z.string(),
      kicker: z.string(),
      lede: z.string(),
      /** For search results and link previews. */
      description: z.string(),
      /** The station it belongs to: its LCD heads the page, its card's frequency, the way back to the dial. */
      station: z.string().optional(),
      /** The LCD's key without a station: capitals, digits and spaces, at most 9. */
      key: z.string().max(9).regex(/^[A-Z0-9 ]+$/).optional(),
      /** Label/value rows under the lede; a row with href is a link (opens a new tab when it leaves the site). */
      facts: z.array(z.object({ label: z.string(), value: z.string(), href: z.string().optional() })).default([]),
      /** When the words were last checked against what they describe, shown at the end. */
      checked: z.string().optional(),
      /** Set by the Arabic version only: the LCD's name in Arabic dots, for a read with no station (the manual). */
      name: z.string().optional(),
      // Until Ahmed approves the words: marked on the page, and the deploy refuses it (as for stations).
      placeholder: z.boolean().default(false),
    })
    .refine((r) => r.station || r.key, { message: 'a read needs a station or its own key' }),
});

// The Arabic version (Ahmed, 2026-12-07): each station's words in Arabic, in a file at the same place under
// src/content/ar/stations/ (src/content/ar/stations/work/elancer.md for work/elancer). Only words: the frequency,
// pictures, links and layout stay in the English file, and src/lib/stations.ts lays one over the other. Lists go in
// the English file's order, one Arabic entry for each (the build checks); a fact's value may be left out where it
// reads the same in both (an address, a name in Latin letters).
const text = z.string().min(1);
const stationsAr = defineCollection({
  loader: glob({ base: './src/content/ar/stations', pattern: '**/*.md' }),
  schema: z.object({
    /** The station's name on the dial, in the LCD's dots and in the stage head (the English file's key). */
    name: text,
    title: text,
    /** Absent: the band and the name, as in English. */
    kicker: text.optional(),
    wall: text.optional(),
    lede: text.optional(),
    tag: text.optional(),
    imageAlt: text.optional(),
    imageCaption: text.optional(),
    /** The hidden station: its Morse line's words in Arabic, for screen readers. */
    morse: text.optional(),
    facts: z.array(z.object({ label: text, value: text.optional() })).default([]),
    actions: z.array(z.object({ label: text })).default([]),
    /** `when` only where the English chapter's is words (HOME, NOW, NEXT): the same in Arabic, in dots. A year stays. */
    chapters: z.array(z.object({ when: text.optional(), title: text, text, alt: text.optional() })).default([]),
    projects: z
      .array(
        z.object({
          status: text,
          title: text,
          formal: text.optional(),
          text,
          facts: z.array(z.object({ label: text, value: text })).default([]),
          link: z.object({ label: text }).optional(),
        }),
      )
      .default([]),
    gallery: z.array(z.object({ alt: text.optional(), caption: text })).default([]),
    placeholder: z.boolean().default(false),
  }),
});

// The long reads in Arabic (Ahmed, 2026-12-08): each read's words, and its own body, in a file at the same place under
// src/content/ar/reads/ (src/content/ar/reads/manual.md for manual). The station, the key and the links of the facts stay
// in the English file, and src/lib/reads.ts lays one over the other. Facts go in the English file's order; a value may
// be left out where it reads the same in both.
const readsAr = defineCollection({
  loader: glob({ base: './src/content/ar/reads', pattern: '**/*.md' }),
  schema: z.object({
    /** The LCD's name in dots, for a read with no station (the manual); a station's read shows the station's name. */
    name: text.optional(),
    title: text,
    kicker: text,
    lede: text,
    description: text,
    facts: z.array(z.object({ label: text, value: text.optional() })).default([]),
    checked: text.optional(),
    placeholder: z.boolean().default(false),
  }),
});

export const collections = { stations, reads, stationsAr, readsAr };
