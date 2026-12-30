# Pulsefold 2.0

**[Open Solar Drift](https://escapist001.github.io/pulsefold/#AgBwDgACC1oAAgECAQIQQhBGAAACAAIAQgASNAAgICBgISRhIE0AQhAEEAIQEgQ-ABAIEEhAgBBCU29sYXIgRHJpZnSIAAUOBR0NKw05D0cPVh9kHw)** · [Open studio](https://escapist001.github.io/pulsefold/) · [Video and files](https://github.com/escapist001/pulsefold/releases/latest) · [Design](DESIGN.md) · [Tests](https://github.com/escapist001/pulsefold/actions/workflows/pages.yml) · [По-русски](docs/ru.md)

<a href="https://escapist001.github.io/pulsefold/#AgBwDgACC1oAAgECAQIQQhBGAAACAAIAQgASNAAgICBgISRhIE0AQhAEEAIQEgQ-ABAIEEhAgBBCU29sYXIgRHJpZnSIAAUOBR0NKw05D0cPVh9kHw">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/preview/cover.jpg">
    <img src="docs/preview/cover.webp" width="100%" alt="Two notes change pitch on the 16-step Pluck track in Pulsefold">
  </picture>
</a>

The Solar Drift link opens an eight-bar track you can edit. Change the bass line and send your version to another musician as a link or QR code. I built the synth with the Web Audio API and encoded the notes, mix and arrangement in the URL so the browser can play it without downloading a recording.

## Make a music video

[![The fifth bar of Solar Drift shown in Orbit, Bloom and Echo](docs/clip-styles.jpg)](https://escapist001.github.io/pulsefold/?view=clip#AgBwDgACC1oAAgECAQIQQhBGAAACAAIAQgASNAAgICBgISRhIE0AQhAEEAIQEgQ-ABAIEEhAgBBCU29sYXIgRHJpZnSIAAUOBR0NKw05D0cPVh9kHw)

[Open Solar Drift in the video editor](https://escapist001.github.io/pulsefold/?view=clip#AgBwDgACC1oAAgECAQIQQhBGAAACAAIAQgASNAAgICBgISRhIE0AQhAEEAIQEgQ-ABAIEEhAgBBCU29sYXIgRHJpZnSIAAUOBR0NKw05D0cPVh9kHw). Pick **Echo**, jump to bar **5** and press **Play** to see how the lines respond to the bass. Try **9:16**, add your name under **Artist**, then choose **Download video**. Pause on a frame you like to save a **PNG** cover.

**Video** on the toolbar works with your own music too. Choose 1, 2, 4 or 8 bars in **Loop** mode. **Song** renders the full arrangement. The browser combines the animation and 48 kHz stereo mix into an MP4 or WebM, depending on codec support. Keep the tab open for browsers that record in real time. Your track stays on your device.

## Record a loop

1. Open [Solar Drift](https://escapist001.github.io/pulsefold/#AQBwDgACC1oAAgECAQIQQhBGAAACAAIAQgASNAAgICBgISRhIE0AQhAEEAIQEgQ-ABAIEEhAgBBCU29sYXIgRHJpZnQ) and press **Space**. Each turn of the wheel is one bar. Drag across a ring to write notes or hold a pad to add an accent.
2. Lock the kick, select **B** and press **Variation**. Drag **Morph** back towards **A**. The kick stays in place while the rest of the beat changes.
3. Press **REC** and play the five voices with keys **1–5**. Pulsefold snaps each hit to the nearest sixteenth note. Press **REC** again to stop recording. No microphone is involved.
4. To set the tempo, drag the **BPM** digits or click them to enter 60–180 BPM. You can also focus the digits and press Enter. Tap the pad or space bar to set the pace by ear. Applying a tempo takes one undo step.

Try [Glass Harbor · 86 BPM](https://escapist001.github.io/pulsefold/#AQFWMgAFDF4AAkAgAEJAAhBDAAACAEIAAgQCNgASURIRQhFSRE4AAkAgBEIAAlA8AAQgBCBCIEBIR2xhc3MgSGFyYm9y), [Velvet Transit · 128 BPM](https://escapist001.github.io/pulsefold/#AQKABgAIDlwAAgICAgJCAhJCAAACABIAQhBCNABhIWEhIGQhpEgAICAgYCQgJCA5AAIQCEFAQgghVmVsdmV0IFRyYW5zaXQ) or [Tidal Echo · 74 BPM](https://escapist001.github.io/pulsefold/#AQVKFgAHClgAAgAQAAIQAkA8AAABAAEAQQASLAAQQBBAEVERFEwAAhACEAJACARFAEIEIAQgEEIgVGlkYWwgRWNobw).

### Try a five-hit rhythm

Select **A** or **B**, open **Rhythm** and choose the hi-hat. Set **Hits** to 5 and **Accents** to 2. Listen to the hi-hat on its own and adjust **Shift** to move all five hits around the 16 steps. The preview follows the track’s tempo and swing.

Apply the rhythm to replace just that instrument in the selected pattern. One **Undo** brings the previous part back.

### Write a bass line

Open **Melody** (♪) and choose **Bass** or **Pluck**. Each column is a sixteenth note. Tap a cell to hear the note, then tap another row to move it up or down. Tap the same cell again to clear it. Use **Accent** or Shift + click for a louder note. With a keyboard, move with the arrow keys and press Enter to edit.

**Listen** loops the selected instrument at the track’s tempo and swing. The two patterns share a pitch at each step, so the melody stays in tune as you blend them. Outlines show notes from the other pattern. **Apply** saves both instruments together. One undo restores the previous take.

## Arrange a track

Open the [eight-bar version of Solar Drift](https://escapist001.github.io/pulsefold/#AgBwDgACC1oAAgECAQIQQhBGAAACAAIAQgASNAAgICBgISRhIE0AQhAEEAIQEgQ-ABAIEEhAgBBCU29sYXIgRHJpZnSIAAUOBR0NKw05D0cPVh9kHw) in **Song** mode. Orange follows playback. The white outline marks the bar you’re editing.

1. Select a numbered bar. Toggle any of its five instruments and set the A/B blend for that bar. Editing a note on the wheel changes the source pattern everywhere it plays.
2. Set the length to **2, 4, 8 or 16 bars**. Repeat the phrase to extend it, reverse the order or copy a bar into the next slot. **Fill** replaces the arrangement in one undoable step.
3. Switch to **Loop** to record more notes. Your arrangement stays available in **Song**.

![Five instrument lanes and the A/B blend across eight bars](docs/arrangement.jpg)

### Import MIDI

**Import MIDI** previews a local file before replacing your work. Undo restores the previous project. The reader accepts Standard MIDI Files up to 2 MiB, type 0 or 1, with PPQ timing in 4/4.

The first two bars with notes become A and B. A single bar fills both patterns. Pulsefold rounds notes to sixteenths, maps channel 10 to drums and matches other notes to bass and pluck phrases.

## Share, export or back up

**Share** gives you a link or a PNG poster with a QR code. Anyone with the link can read and edit a copy. Both patterns, the preset, mix, tempo, key, swing and arrangement travel in the URL, including disabled voices. Version 1.0 links still open.

**Export** renders the song or up to eight repeats of the loop. Track levels, mutes and solos affect the export. Master volume controls monitoring only.

| File | Contents |
| --- | --- |
| WAV | A stereo mix at 44.1 kHz, 16-bit |
| MIDI | Five parts with tempo, pitch, velocity and timing. Your music software supplies the sounds. |
| ZIP | Five stereo WAVs with the same start time. Each stem gets its own soft saturation, so their sum may sound slightly different from the mix. |

Open **My tracks** to save named takes, search by title, rename a copy or download a single `.pulsefold.json` file. Deleting a take requires a second press. If you edit a shared track, your previous draft stays in the library.

**Back up all** saves the draft and library together. **Import file** merges a backup up to 2 MiB and skips exact duplicates. Clearing site data removes local copies, so download a backup first.

## How it works

The audio clock drives playback and the display. I schedule notes slightly ahead of time in Web Audio so the beat keeps playing while Three.js draws the next frame.

| Source | Implementation |
| --- | --- |
| [Sequence model](src/model.ts) | A and B each hold five lanes of 16 steps. Silence, hits and accents have velocities of 0, 0.72 and 1. The fader blends them before mixing. Variation borrows phrases from the same instrument and skips locked lanes. |
| [Synthesis and clock](src/audio.ts) | Five synthesized voices use deterministic noise, stereo taps and soft saturation. The scheduler queues Web Audio sources ahead of playback. |
| [Interaction](src/Sequencer.tsx) | A drag creates one undo entry. The grid accepts arrow keys and Enter. Sliders and knobs also work from the keyboard. |
| [3D instrument](src/turntable.ts) | Three.js builds curved keycaps, a lathed case and instanced posts. Small textures load first. A script generates [two 4096 × 4096 material maps](scripts/materials.mjs). |
| [Export](src/export.ts) | A worker wraps ringing notes into the start of the WAV loop and writes Type 1 MIDI. |
| [Music video](src/clipVideo.ts) | [Canvas](src/clipArt.ts) draws each frame from the score and the stereo mix. WebCodecs and Mediabunny encode it with timestamps tied to the audio clock. MediaRecorder handles real-time capture on other browsers. |
| [Sharing](src/poster.ts) | A versioned binary format packs four steps per byte. Canvas draws the audible rhythm and a QR code for the editable score. |
| [Offline support](scripts/offline.mjs) | Each build generates a versioned service worker that caches the app, worker and presets. High-resolution textures are optional. |

Turn on **3D** and press the [layers button](docs/layers.jpg) to separate the rings. You can play the pads as they move. Software rendering uses a smaller mesh and direct lighting. Browsers without WebGL use the flat editor. The [mobile layout](docs/mobile.jpg) stacks the instrument and mixer.

## Controls

| Gesture | Result |
| --- | --- |
| Click, tap or drag | Add or erase notes in the highlighted pattern |
| Shift + click, hold or Accent | Make a note louder |
| 1–5 or colored pads | Play a voice or record it while REC is lit |
| A / B and the fader | Jump to a pattern or blend them. At 50% the editor switches to B. |
| Drag a knob up or right | Increase a value. Tap the left or right half for a single step. |
| M / S / padlock | Mute, solo or protect a lane from variations |
| Ctrl or ⌘ + Z, add Shift to redo | Undo or restore an edit |
| Cover art | Choose from six presets or save named copies on this device |

## Run locally

Use Node.js 24 and npm. Pulsefold runs in the browser without an account, API keys, analytics or remote audio processing.

```sh
npm ci
npm run dev
```

To test and preview a production build, run these commands in a separate terminal.

```sh
npm test
npm run build
npm run preview
```

Run `npm run test:e2e` with local Chrome. By default Playwright starts a development server. To test the preview instead, set `APP_URL` to its root URL. In CI, Chromium tests the production build, including offline playback.

After the production app loads over HTTPS or localhost, it can reopen offline as long as the browser keeps its cache.

I generated the six cover illustrations with OpenAI ImageGen. The repository contains the code for the instrument, synthesized voices, controls and interface artwork. [Third-party notices](public/THIRD_PARTY_NOTICES.txt).
