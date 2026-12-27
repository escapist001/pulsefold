---
name: Pulsefold
description: A circular rhythm machine with five color-coded voices and two patterns.
colors:
  ink: "#242527"
  muted: "#595a5b"
  signal: "#fb4c19"
  primary: "#222325"
  primary-hover: "#3a3b3e"
  white: "#ffffff"
  focus: "#0064da"
  kick: "#ff5835"
  snare: "#ffbd32"
  hi-hat: "#41d9ad"
  bass: "#4daaff"
  pluck: "#b690ff"
  selected: "#313235"
  dialog: "#f3f2ef"
typography:
  display:
    fontFamily: "'Manrope Variable', system-ui, sans-serif"
    fontSize: "clamp(26px, 2.2vw, 34px)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.04em"
  body:
    fontFamily: "'Manrope Variable', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.4
  label:
    fontFamily: "'Manrope Variable', system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 800
    letterSpacing: "0.07em"
  tempo:
    fontFamily: "'IBM Plex Mono', monospace"
    fontSize: "30px"
    fontWeight: 500
    lineHeight: 1.12
    letterSpacing: "-0.04em"
  readout:
    fontFamily: "'IBM Plex Mono', monospace"
    fontSize: "12px"
    fontWeight: 500
rounded:
  step: "6px"
  pad: "8px"
  key: "10px"
  field: "11px"
  primary: "13px"
  display: "18px"
  dialog: "26px"
  machine: "37px"
spacing:
  steps: "4px"
  actions: "12px"
  controls: "16px"
  dialog: "26px"
components:
  primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.white}"
    rounded: "{rounded.primary}"
    padding: "0 21px"
  primary-hover:
    backgroundColor: "{colors.primary-hover}"
  bank:
    rounded: "{rounded.key}"
    height: "49px"
    padding: "0 15px"
  bank-selected:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.white}"
  voice-pad:
    rounded: "{rounded.pad}"
    width: "44px"
    height: "31px"
  step:
    typography: "{typography.readout}"
    height: "46px"
    rounded: "{rounded.step}"
  morph:
    height: "34px"
    width: "100%"
  field:
    rounded: "{rounded.field}"
    backgroundColor: "{colors.white}"
    padding: "12px"
  dialog:
    backgroundColor: "{colors.dialog}"
    rounded: "{rounded.dialog}"
    width: "min(490px, 94vw)"
  notice:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    padding: "12px 21px"
---
# Design System: Pulsefold

## Overview

**Creative North Star: "The Film Editing Desk"**

The black wheel sits in a single silver enclosure. Its index marks time. A musician can follow one beat across all five rings, then find the corresponding voices in the mixer by color and waveform.

Daylight catches the top edges of the keys and falls into the seams around the display. The sleeve in the display identifies the current preset even when its name runs out of space.

**Key Characteristics:**

- One clockwise timeline shared by five voices.
- Raised keys, recessed readouts and a textured metal deck.
- Stable numeric widths as values change.

## Colors

Warm gray metal and graphite surround five saturated pad colors.

### Primary

**Signal orange** marks the Morph thumb and the active Accent lamp. Related oranges mark the transport, Variation and waveform progress. **Charcoal** gives Export and dialog actions a solid fill. **Focus blue** outlines keyboard targets on the deck.

### Secondary

| Voice | Pigment | Ring from outside |
| --- | --- | --- |
| Kick | Vermilion | 1 |
| Snare | Amber | 2 |
| Hi-hat | Mint | 3 |
| Bass | Sky blue | 4 |
| Pluck | Lilac | 5 |

**The Voice Order Rule.** Read the rings from the rim inward and the mixer from the top down. Each position keeps its pigment in both views.

### Neutral

Use ink for control names and muted gray for supporting text. White type marks the selected pattern. The warm dialog surface keeps the deck visible through a dimmed backdrop.

## Typography

Manrope Variable carries the wordmark, control names and prose in English and Russian. IBM Plex Mono sets the numeric scales, tempo and shortcuts.

### Hierarchy

- **Display** uses the heaviest weight and tight spacing for the wordmark. It scales down to 20–27px on phones.
- **Titles** use 24px in dialogs and 18–22px for the desktop song name. Truncate the song name on one line to protect the tempo control.
- **Body** sets the default rhythm. Dialog explanations use 14px type with a 1.55 line height.
- **Labels** use spaced capitals for dial names and Morph. Voice names use mixed case at 750 weight.
- **Readouts** use medium-weight digits. Dial values sit between mixer numbers and tempo in size. The tempo drops to 24px on phones.

## Layout

Center the studio between a utility header and a narrow status footer. On wide screens the wheel occupies 52% of the deck and the controls take 48%. A fine vertical seam separates them. Align the display, three dials, five mixer lanes, Morph and edit keys in that order.

At desktop heights of 850px and 775px, reduce vertical spacing in two stages. At widths up to 1110px, tighten the mixer columns. At 919px and below, stack the instrument above the controls, remove the seam and cap the studio at 640px. At 610px and below, use 96% of the page width and wrap each grid voice into two rows of eight. At 400px and below, hide the separate volume numbers.

## Elevation & Depth

Alloy grain repeats at 550px across the background and 320px on the enclosure. The circular well casts a broad shadow. In tilt mode the shadow follows the rendered object.

**The Key Travel Rule.** A pressed edit key moves down 2px and trades its bright upper edge for an inset shadow. The selected bank stays 1px lower with an orange light.

### Shadow Vocabulary

- Raised key (`--edge`) combines a white inset highlight, a darker lower lip and two soft shadows.
- Pressed key (`--pressed`) uses `inset 0 2px 3px #34353650, 0 1px 1px #fff`.
- Dialog uses `0 40px 100px #10121455, inset 0 1px 2px #fff` over a 5px backdrop blur.

## Shapes

The transport, rotary controls and screw heads are circular. Concentric sectors divide each ring into 16 equal steps. Rectangular controls have progressively smaller corners from enclosure to display to key to step. On phones the enclosure radius contracts to 24px and the display to 15px.

## Components

**Sequencer.** Step one sits at twelve o’clock. A press toggles a pad. Dragging applies the initial value once to each new pad. Hold one pad for 450ms to accent it, or use Shift or Accent to switch between ordinary and accented hits. Cancelling a stroke restores the previous state. Tilt allows pointer movement over the model and dragging from empty space. Ring separation is available while tilted.

**Grid.** The same sequence appears as numbered buttons with a dot for accents and a white outline for the current step. Left and right move one step, up and down move one voice, and Home and End reach the limits of a voice. A flat circular view remains playable when WebGL is unavailable.

**Display and dials.** The sleeve, title and waveform open the preset shelf. Drag tempo or a dial up or right to increase it. Click either half of a dial to change it by one. Arrow keys move by one and Page Up or Page Down by five. Tempo buttons dim at 60 and 180 BPM.

**Mixer.** Each colored preview key pairs a waveform with the voice name. With REC enabled, the keys and shortcuts 1–5 record hits. Silent lanes dim the pad and fader. Mute turns red, Solo turns yellow and the lock protects a lane from Variation.

**Pattern keys and Morph.** A and B jump to opposite ends of the fader. Morph blends the velocity of each hit. Edits go to A below 50% and B from 50% onward. The selected key shows the edit destination.

**Utilities and dialogs.** Export darkens the header’s right edge and lightens on hover. Disabled edit keys fade to 52% opacity. Preset sleeves sit three across and lift 3px on hover. Name fields use a thin gray border. A dark notice near the bottom reports feedback and errors.

**Focus and motion.** Use a 3px outline with a 4px offset on the deck. Focus turns peach inside the display and light blue over the transport. Reduced motion removes CSS transitions and animations, snaps the 3D controls into place and advances the wheel index in whole steps.

## Do's and Don'ts

### Do:

- **Do** keep all 16 steps of a voice together when the grid wraps.
- **Do** pair each of the five voice colors with its waveform and name in the mixer.
- **Do** keep the 3px focus outline distinct from the current step.

### Don't:

- **Don't** let a long preset name push the three-digit tempo off the display.
- **Don't** change the clockwise step order when the rings separate.
- **Don't** hide the grid switch when 3D rendering is unavailable.
