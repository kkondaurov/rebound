# Rebound

**[Play Rebound in your browser](https://kkondaurov.github.io/rebound/)**

Every time a ball lands, it plucks a pair of slightly detuned strings. Drag one higher and it takes longer to come back down. Set two neighbouring lanes to **4** and **5** and listen for the moment they land together again.

[![Rebound’s twelve keys, bouncing balls and controls](docs/rebound.png)](https://kkondaurov.github.io/rebound/)

## Play

Press **Play** or the space bar. Pick one of five patches from the display. Try **Glasshouse** for slow, shifting patterns or **Night Freight** for a driving bass line.

| Control | What it does |
| --- | --- |
| Drag a ball up or down | Set the time between landings in sixteenth notes |
| Shift-click or Alt-click a lane | Move the next hit one step later or earlier. Use Option on a Mac |
| Right-click or double-tap a lane | Mute or unmute it |
| Tap an ivory key or press its keyboard shortcut | Pluck a note, even while paused |
| Turn Tone, Sustain or Space | Adjust the pick attack, decay or room sound |
| Vary | Keep the lowest string and change the rhythm above it |
| WAV | Download eight bars of the pattern as 48 kHz stereo audio |

The export starts from beat one with the echoes already ringing. Manual playing is live only. All lanes restart at the eight-bar boundary, so a length that doesn’t divide 128 will change phase there. Reloading clears your edits.

For offline use, [download the single HTML file](https://raw.githubusercontent.com/kkondaurov/rebound/main/docs/index.html) and open it in a browser. All synthesis runs locally.

## How it works

The same [Blood](https://github.com/anomalyco/blood/tree/v0.0.19) code drives the browser instrument and the native WAV renderer. There are no recorded samples.

- [The sequencer](rebound/engine.blood) tracks the length, phase and mute state of each lane.
- [The sound engine](rebound/strings.blood) models 24 vibrating strings with digital waveguides, a stereo echo and a four-line reverb.
- [The controls](rebound/controls.blood) handle dial movement, patch defaults and 60 levels of undo.
- [The display](rebound/display.blood) turns the musical clock into ball positions, trails and string vibrations. Dragging uses the same scale as drawing.
- [The renderer](rebound/render.blood) exports 16-bit WAVs and includes a twelve-bar arrangement of **Copper Rain**.
- [The browser panel](panel/) uses HTML and CSS for layout. JavaScript sends input to [Blood’s WebAssembly exports](rebound/web.blood), draws on Canvas, connects the AudioWorklet and starts downloads.

[The model checker](rebound/model_tests.blood) explores 270 settings and 4,860 transitions for one lane. Its deliberately broken version demonstrates how a note can disappear when the cycle gets shorter but its offset stays the same. [The audio tests](rebound/strings_tests.blood) check that changing the audio buffer size leaves the samples unchanged.

## Build

Put [Blood 0.0.19](https://github.com/anomalyco/blood/releases/tag/v0.0.19), Clang and `wasm-ld` on your PATH. From the repository root, run

```sh
blood run
```

[The builder](tools/main.blood) fetches the pinned verification package, checks the engine, runs its tests and builds both targets. Open `build/Rebound.html` to play offline. The native renderer is `build/rebound`. The build was tested on Apple Silicon with Clang 21 and LLD 21.

```sh
build/rebound demo "build/Copper Rain.wav"
build/rebound 3 "build/Night Freight.wav" loop
```

Choose patches 1 through 5. Omit `loop` for a cold start with a three-second decay. Use a fresh output filename.

| Command | When to use it |
| --- | --- |
| `blood test` | Check the [single-file packer](tools/pack.blood) and [WAV comparison](tools/compare.blood) |
| `blood run -- pack` | After editing the panel, rebuild `docs/index.html` with the included `bin/rebound.wasm`. This skips the WebAssembly toolchain |
| `blood run -- site` | Test and rebuild both targets, then refresh `bin/rebound.wasm` and `docs/index.html` for GitHub Pages |

GitHub Pages serves [docs](docs/) directly from `main`. Commit both generated files with engine changes.

### Optional browser test

After building, use Chrome, Node.js 20 or newer and Playwright Core for the [browser test](tests/browser/qa.cjs). Node is only needed for browser automation.

```sh
npm ci --prefix tests/browser --ignore-scripts
blood run -- browser
```

The test drives the controls, measures the live audio graph, checks phone and desktop layouts and downloads each patch during playback. Blood compares the five WAVs byte for byte with fresh native renders. To test a deployed page, pass its URL after `browser`.

The [Blood runtime notice](panel/BLOOD-LICENSE.txt) and [third-party notices](panel/THIRD-PARTY-NOTICES.md) accompany the compiled module.
