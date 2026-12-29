# Pulsefold 2.0

**Draw two beats. Arrange a song. Share the score in one QR code.** Pulsefold turns two patterns into a performance by changing the blend and the instruments on each bar. Open a shared poster, mute a part in the breakdown, then bring all five stems into your music software.

[**Play Pulsefold**](https://escapist001.github.io/pulsefold/) · [Demo video and sample files](https://github.com/escapist001/pulsefold/releases/latest) · [Русская версия](docs/ru.md) · [Design system](DESIGN.md) · [Builds and tests](https://github.com/escapist001/pulsefold/actions/workflows/pages.yml)

[![Pulsefold playing surface showing the five rings of Solar Drift, a five-channel mixer and the A/B blend control](public/preview.jpg)](https://escapist001.github.io/pulsefold/)

## New in 2.0

[![An eight-bar arrangement with five color-coded instruments over the exploded 3D wheel](docs/arrangement.jpg)](https://escapist001.github.io/pulsefold/#AgBwDgACC1oAAgECAQIQQhBGAAACAAIAQgASNAAgICBgISRhIE0AQhAEEAIQEgQ-ABAIEEhAgBBCU29sYXIgRHJpZnSIAAUOBR0NKw05D0cPVh9kHw)

[Play the eight-bar build](https://escapist001.github.io/pulsefold/#AgBwDgACC1oAAgECAQIQQhBGAAACAAIAQgASNAAgICBgISRhIE0AQhAEEAIQEgQ-ABAIEEhAgBBCU29sYXIgRHJpZnSIAAUOBR0NKw05D0cPVh9kHw)

1. Select **Song** to hear an eight-bar build. Select any numbered bar to edit its five voices and its A/B blend. Orange tracks playback, a white outline marks the bar you edit.
2. Choose **2, 4, 8 or 16 bars**. Extend a phrase by repeating it, reverse the order or copy a bar into the next slot. The Fill menu writes a new arrangement in one undoable step. Loop keeps your arrangement while you record.
3. Use **Import MIDI** to reinterpret a local file on Pulsefold's five voices. The import preview asks before replacing your work. Undo restores the previous project.
4. **Export** renders the active arrangement as a stereo WAV, a five-part MIDI or a ZIP with five aligned stereo WAVs. **Share** carries both patterns and the full arrangement, including disabled voices. Original 1.0 links still work.

### Keep your takes

- **My tracks** opens your local library. Name a take, find it by title, rename it or keep several arrangements of the same beat. Deleting a version requires a second press.
- Download a track as a **.pulsefold.json** file or choose **Back up all** to include the draft and the saved collection. **Import file** merges the music into your library and skips exact duplicates. The import limit is 2 MiB.
- Open a shared link and save a copy without changing the existing draft. If you start editing the shared track, the last local draft remains accessible from the library.
- Click the **BPM** digits or press Enter while they have focus. Type 60–180 or tap a pulse on the pad or space bar. Apply the result as one undoable change. Dragging the tempo still works.

## A first take

1. Open [Solar Drift](https://escapist001.github.io/pulsefold/#AQBwDgACC1oAAgECAQIQQhBGAAACAAIAQgASNAAgICBgISRhIE0AQhAEEAIQEgQ-ABAIEEhAgBBCU29sYXIgRHJpZnQ) and hit **Space**. Each turn is a bar. Paint notes on a ring or hold a pad to give it an accent.
2. Lock the kick, select **B** and press **Variation**. Pull **Morph** slowly back towards **A**. Shared beats hold their ground as the other hits fade in and out.
3. Press **REC** and play the five voices with **1–5**. Each hit lands on the closest sixteenth note. Stop recording, then keep the take as a stereo WAV, a five-track MIDI file or a link.
4. Open **Share** and download the QR poster. It contains both patterns, the preset, the mix, tempo, key and swing. Opening it gives the listener their own editable copy.

Try a different starting point with [Glass Harbor · 86 BPM](https://escapist001.github.io/pulsefold/#AQFWMgAFDF4AAkAgAEJAAhBDAAACAEIAAgQCNgASURIRQhFSRE4AAkAgBEIAAlA8AAQgBCBCIEBIR2xhc3MgSGFyYm9y), [Velvet Transit · 128 BPM](https://escapist001.github.io/pulsefold/#AQKABgAIDlwAAgICAgJCAhJCAAACABIAQhBCNABhIWEhIGQhpEgAICAgYCQgJCA5AAIQCEFAQgghVmVsdmV0IFRyYW5zaXQ) or [Tidal Echo · 74 BPM](https://escapist001.github.io/pulsefold/#AQVKFgAHClgAAgAQAAIQAkA8AAABAAEAQQASLAAQQBBAEVERFEwAAhACEAJACARFAEIEIAQgEEIgVGlkYWwgRWNobw).

## Under the surface

![The five rings lifted apart in 3D, showing the stepped carriers and metal supports](docs/layers.jpg)

Switch on **3D**, then use the layers button to pull the instrument apart. Pad picking follows the position of each ring during the transition. A software renderer uses a smaller mesh and direct lighting. Browsers without WebGL get a flat editing surface. The [mobile layout](docs/mobile.jpg) stacks the instrument and mixer.

| Subsystem | How it works |
| --- | --- |
| [Sequence model](src/model.ts) | Two banks of 80 steps. Silence, normal and accent map to 0, 0.72 and 1. The fader interpolates their velocities before the mixer. Variation borrows rhythmic phrases from the same instrument and preserves locked lanes. |
| [Synthesis and clock](src/audio.ts) | Five synthesized voices, deterministic noise, stereo taps and soft saturation. A look-ahead scheduler queues Web Audio sources. The display reads playback position from the audio clock. |
| [Interaction](src/Sequencer.tsx) | A pointer stroke records one undo entry. A fallback grid supports arrow keys and Enter. Native sliders and the rotary controls support keyboard input. |
| [Physical model](src/turntable.ts) | Procedural Three.js geometry, curved keycaps, a lathed case, instanced posts and two [reproducible 4096 × 4096 material maps](scripts/materials.mjs). Compact textures load first. |
| [Export](src/export.ts) | A worker renders a 44.1 kHz, 16-bit stereo WAV and wraps note tails into the start of the loop. Type 1 MIDI stores tempo, pitch, velocity and timing. The receiving instrument determines its sound. |
| [Sharing](src/poster.ts) | A versioned binary score packs four steps into each byte. A local canvas prints the audible rhythm and an editable URL as a QR code. |
| [Offline support](scripts/offline.mjs) | Each production build generates a versioned service worker. It caches the application shell, worker and presets. High-resolution textures are optional. |

## Controls

| Gesture | Result |
| --- | --- |
| Click, tap or drag | Add or erase notes in the lit bank |
| Shift + click, hold, or Accent | Give a note extra weight |
| 1–5 or colored pads | Audition voices, or record while REC is lit |
| A / B and the fader | Jump to a pattern or blend them. At 50% the editor switches to B |
| Drag a knob up or right | Increase a value. Tap its left or right half for one step |
| M / S / padlock | Mute, solo or protect a lane from variations |
| Ctrl or ⌘ + Z, add Shift to redo | Undo or restore an edit |
| Cover art | Open six presets and save named copies on this device |

## Run locally

Use Node.js 24 and npm. The app has no API keys, build-time accounts or server dependency.

```sh
npm ci
npm run dev
```

```sh
npm test
npm run build
npm run preview
```

Browser tests use local Chrome by default. In CI, Playwright runs the production build on Chromium, including the offline scenario. To exercise a separate preview server, set `APP_URL` to its root URL before running `npm run test:e2e`.

## Boundaries

Each of the two source patterns is one bar of 16 steps. Song mode automates the blend and voice selection over up to 16 bars. Edits to A or B apply throughout. Loop exports up to eight repeats. Master volume only affects monitoring. Track levels and mute/solo are part of the export. Each WAV stem has its own soft saturation, so their sum can sound slightly different from the stereo mix. REC captures pad hits without microphone access.

The MIDI reader accepts Standard MIDI Files (type 0 or 1, PPQ, 4/4, up to 2 MiB). It takes the first two bars with notes, duplicates a single bar, rounds to sixteenths, maps channel 10 percussion and fits other notes to bass and pluck phrases. For the original swing, mix, arrangement and both source patterns, use the editable link.

Drafts and named copies live in the current browser. Clearing site data removes them. Save a link before switching devices. Anyone with a link can read its contents. No account, analytics or remote audio processing is required. After a successful first load on HTTPS or localhost, the production app can reopen offline while the browser retains its cache.

The six original sleeve illustrations were generated with OpenAI ImageGen. The percussion and melodic voices are synthesized in code. The instrument, its interaction model and UI artwork are built in the repository. See [third-party notices](public/THIRD_PARTY_NOTICES.txt).
