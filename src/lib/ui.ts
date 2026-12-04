// Interface strings in one place, so an Arabic (RTL) version can translate them later (QR-08).
// Station content lives in src/content/stations/; this file holds only the radio's own labels.

export const ui = {
  siteName: 'Ahmed Hamdan',
  siteRole: 'Cybersecurity · Full-stack',
  siteTagline: 'Cybersecurity graduate and full-stack developer',
  // The home page's description for search results and link previews.
  siteDescription:
    'Ahmed Hamdan, cybersecurity graduate and full-stack developer. I build web apps with Laravel and React, with security designed in from the start.',
  skipToContent: 'Skip to content',
  radio: 'Radio',
  stations: 'Stations',
  band: 'Band',
  tunedTo: 'Tuned to',
  tuningDial: 'Tuning dial',
  searching: 'SEARCHING',
  // LCD text for screen readers while the dial sits between stations.
  searchingText: 'Searching between stations',
  previousStation: 'Previous station',
  nextStation: 'Next station',
  // The LCD docked at the top of a phone screen: a press scrolls back up to the dial.
  backToDial: 'Back to the dial',
  tuning: 'TUNING',
  // Under the speaker, which is also the volume knob.
  volumeLabel: 'VOLUME',
  tuned: 'TUNED',
  afc: 'AFC',
  fm: 'FM',
  mhz: 'MHz',
  signal: 'SIGNAL',
  // Footer hint without JavaScript: the dial marks are plain links.
  hintStatic: { strong: 'Pick a station', rest: ' on the dial' },
  // Footer hint once the tuner script runs and the keyboard shortcuts work.
  hintLive: { strong: 'Turn the dial', rest: ' · 1–5 jump to a band · ← → next station' },
  // The same on a touch screen, where the dial window is dragged.
  hintTouch: { strong: 'Drag along the dial', rest: ' or tap a station' },
  // Panel between stations.
  idleKicker: 'BETWEEN STATIONS',
  idleHeading: 'Turn the dial',
  idleText: 'Or press 1 to 5 to jump to a band.',
  idleTextTouch: 'Let go near a station and it locks in.',
  placeholder: 'PLACEHOLDER',
  contactHeading: 'Reply on this frequency',
  // A link out of the site opens a new tab, so the radio and the music keep playing.
  newTab: 'opens in a new tab',
  // The line under the ways to reach Ahmed (CONTACT), and the same words on the LED wall after the goodbye
  // eyes at the end of the dial (src/scripts/wall.ts), in two parts.
  goodbye: 'Thanks for tuning in. Hope to see you again.',
  goodbyeWall: ['THANKS FOR TUNING IN', 'HOPE TO SEE YOU AGAIN'],
  // The end of the dial, past the last station (src/lib/dial.ts, END): its panel, the LCD's key cells, the
  // stage head, and what screen readers hear.
  endKicker: 'END OF THE DIAL',
  endHeading: 'Thanks for tuning in',
  endText: 'Hope to see you again.',
  // The LCD's key cells at the end of the dial (Ahmed confirmed SEE YOU, 2026-12-02).
  endKey: 'SEE YOU',
  endOfDial: 'End of the dial',
  // The first page of a visit opens with the radio switched off and this in the panel (src/scripts/main.ts,
  // Ahmed 2026-12-02): pressing it is the click browsers ask for before they play sound, so the radio and the
  // first song come on together.
  powerKicker: 'RADIO OFF',
  powerHeading: 'Turn on the radio',
  powerText: 'The music comes on with it. You can pause it any time.',
  powerButton: 'Turn on',
  // The same on the LED wall, in dots.
  powerWall: 'TURN ON',
  // Music player (shown only when src/data/tracks.ts lists a track) and the volume (the speaker, or a row
  // of LEDs in the song list on phones).
  listen: 'What I listen to',
  track: 'Track',
  play: 'Play',
  pause: 'Pause',
  previousSong: 'Previous song',
  nextSong: 'Next song',
  playlist: 'Playlist',
  // The song's position (a popover from the song's name and time).
  position: 'Song position',
  positionOf: 'of',
  dialFx: 'DIAL FX',
  volume: 'Volume',
  // Photos opened large (src/scripts/photos.ts).
  openPhoto: 'Open photo',
  closePhoto: 'Close',
  previousPhoto: 'Previous photo',
  nextPhoto: 'Next photo',
  photoOf: 'of',
} as const;
