# Pulsefold

**Draw two beats. Play everything between them.** Pulsefold is a browser instrument that turns two drum patterns into an editable loop. Each hit has its own intensity as you move the fader. Send the whole composition as a link or print a poster someone can scan and remix.

[**Play Pulsefold**](https://escapist001.github.io/pulsefold/) · [Demo video and sample files](https://github.com/escapist001/pulsefold/releases/latest) · [Русская версия](docs/ru.md) · [Design system](DESIGN.md) · [Builds and tests](https://github.com/escapist001/pulsefold/actions/workflows/pages.yml)

[![Pulsefold playing surface showing the five rings of Solar Drift, a five-channel mixer and the A/B blend control](public/preview.jpg)](https://escapist001.github.io/pulsefold/)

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

A project is one bar with 16 steps. WAV and MIDI repeat that bar up to eight times. The master volume sets your listening level. Track levels are part of the export. REC captures pad hits, and never requests microphone access.

Drafts and named copies live in the current browser. Clearing site data removes them. Save a link before switching devices. Anyone with a link can read its contents. No account, analytics or remote audio processing is required. After a successful first load on HTTPS or localhost, the production app can reopen offline while the browser retains its cache.

The six original sleeve illustrations were generated with OpenAI ImageGen. The percussion and melodic voices are synthesized in code. The instrument, its interaction model and UI artwork are built in the repository. See [third-party notices](public/THIRD_PARTY_NOTICES.txt).
