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

- [The sequencer](rebound/engine.blood) tracks the length, phase and mute state of each lane. The balls and the audio share the same musical clock.
- [The sound engine](rebound/strings.blood) models 24 vibrating strings with digital waveguides, a stereo echo and a four-line reverb.
- [The renderer](rebound/render.blood) exports 16-bit WAVs and includes a twelve-bar arrangement of **Copper Rain**.
- [The browser panel](panel/) draws the instrument and runs the WebAssembly engine in an AudioWorklet.

[The model checker](rebound/model_tests.blood) explores 270 settings and 4,860 transitions for one lane. Its deliberately broken version demonstrates how a note can disappear when the cycle gets shorter but its offset stays the same. [The audio tests](rebound/strings_tests.blood) check that changing the audio buffer size leaves the samples unchanged.

## Build

To change the browser controls, edit the files in [panel](panel/) and repack the included WebAssembly module with Python 3.

```sh
python3 panel/pack.py bin/rebound.wasm docs/index.html
```

To build the engine, use [Blood 0.0.19](https://github.com/anomalyco/blood/releases/tag/v0.0.19), Clang and wasm-ld on your PATH. The first test run fetches the pinned Blood verification package. The build was tested on Apple Silicon with Clang 21 and LLD 21.

```sh
sh build.sh
build/rebound demo "build/Copper Rain.wav"
build/rebound 3 "build/Night Freight.wav" loop
```

The build produces `build/Rebound.html` and a native renderer. Choose patches 1 through 5. Omit `loop` for a cold start with a three-second decay. Use a fresh output filename.

### Verify both targets

With Node.js 20 or newer, run the comparison in an empty output directory. The Chrome integration test checks the live audio graph, controls, touch input and a downloaded loop against the native renderer.

```sh
mkdir -p build/comparison
node tests/compare.mjs build/rebound.wasm ./build/rebound build/comparison
cd tests/browser
npm ci --ignore-scripts
npm test -- ../../build/Rebound.html
```

GitHub Pages serves [docs](docs/) directly from `main`. After changing the engine, copy the tested files into place and commit them with the source.

```sh
# From the repository root
cp build/rebound.wasm bin/rebound.wasm
cp build/Rebound.html docs/index.html
```

The [Blood runtime notice](panel/BLOOD-LICENSE.txt) and [third-party notices](panel/THIRD-PARTY-NOTICES.md) accompany the compiled module.
