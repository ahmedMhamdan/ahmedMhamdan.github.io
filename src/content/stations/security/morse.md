---
# The hidden station (Ahmed, 2026-12-07): not printed on the dial, passed by when seeking, left out of the sitemap.
# Turning the knob, dragging along the dial or the arrow keys on the knob find it. It sends `morse` in Morse code:
# the LED wall blinks it on a lamp and records it on a tape, the speaker beeps it while the radio's sound is on, and
# the panel decodes it letter by letter (src/lib/morse.ts keeps the three in step).
# A secret (Ahmed, 2026-12-08): the lede and the words under it stay sealed until the line has come through once,
# then decode (src/scripts/panel.ts). The words never explain the Morse.
band: security
key: MORSE
freq: 99.9
title: Off the dial
kicker: NOT ON THE DIAL
layout: signal
scene: morse
hidden: true
morse: YOU FOUND ME
lede: Good ear. Not many people find this station, and in security, finding what's hidden is the whole job.
actions:
  - { label: Write to me, to: contact, primary: true }
---

When you write to me, put **99.9** in the subject, and I'll know you found it.
