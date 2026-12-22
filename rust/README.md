# Rebound in Rust

[Play the Rust edition](https://kkondaurov.github.io/rebound/rust/) or open [the offline page](../docs/rust/index.html) in Chrome. Press Space, then drag a ball. A landing plucks two slightly detuned strings. The twelve keys also play while the sequencer is stopped. **WAV** renders eight bars of the current settings with a full warm-up pass. Everything needed to play is in the HTML file.

[Compare both engines](https://kkondaurov.github.io/rebound/compare/) to run the Blood and Rust WebAssembly modules side by side, hear either render and compare every byte. The timings shown below the player come from the recorded run. Switching playback between files may introduce a brief gap.

## Controls

| Gesture | Result |
| --- | --- |
| Space or Escape | Start or pause, or stop and rewind |
| Drag a ball | Change its cycle length from 2 to 16 sixteenth notes |
| Shift-click or Alt-click | Shift the next note later or earlier by one step |
| Right-click or double tap | Toggle mute |
| Turn Tone, Sustain or Space | Adjust the pick attack, decay or room sound |
| Shift-drag or double click a dial | Move in fine steps or restore the preset value |
| Vary, then Undo | Change the rhythm while keeping the bass, then restore it |

The sequencer resets at the eight-bar loop boundary. The delay lines continue ringing. Notes you play manually stay out of the export.

## Build and test

This edition uses the Rust standard library, Cargo and no external crates. The published build uses Rust 1.91.1 on Apple Silicon. Run the following commands from this directory (`rust/`). Install the WebAssembly target for the selected compiler once, then run the native build driver.

```sh
rustup target add wasm32-unknown-unknown
cargo run --release --bin studio
```

The driver runs the tests, builds the native renderer and WebAssembly module, and packs [the Rust player](../docs/rust/index.html). It assumes the default Cargo target directory. To reuse the [included module](../bin/rebound-rust.wasm), run `cargo run --release --bin studio -- pack`. The native CLI accepts patch numbers 1 through 5, plus the twelve-bar Copper Rain performance. It refuses to overwrite a file. Omit `loop` for a cold start with three seconds of decay.

```sh
cargo run --release -- 1 copper-loop.wav loop
cargo run --release -- 3 freight.wav
cargo run --release -- demo performance.wav
cargo test --release --locked
```

The optional browser test uses Chrome and Playwright Core. It drives playback and editing, checks responsive layouts and touch, and compares all five downloads with freshly rendered native audio.

```sh
npm ci --prefix ../tests/browser --ignore-scripts
cargo run --release --bin studio -- browser
```

## Source map

* [panel.rs](src/panel.rs) contains the five scores, controls, undo, note timing, throw geometry and animation.
* [strings.rs](src/strings.rs) processes 24 digital waveguides, stereo delay and reverb in caller-provided memory.
* [math.rs](src/math.rs) matches the reference engine's floating-point operations for pitch, pick excitation and decay. The private approximations cover only this instrument's inputs. The optional `std-math` feature switches back to the original port's standard f32 functions.
* [render.rs](src/render.rs) builds stereo WAVs and the demo using the live callback.
* [web.rs](src/web.rs) exposes the buffer interface to the trusted [browser panel](../panel/). The host allocates a fixed set of buffers once for each editor, worklet or export instance. Dropping that instance releases its memory. Keep the pointer, size, alignment and aliasing contract when changing the host. The engine forbids unsafe code outside this boundary.
* [model.rs](tests/model.rs) checks the finite lane model and reconstructs a shortest failing edit sequence. [audio.rs](tests/audio.rs) measures allocations on the callback thread with a test-only global allocator. This counts allocations. It cannot detect all buffer copies.
* [studio.rs](src/bin/studio.rs) builds the single-page player, runs the test suite and compares downloaded audio.

See [the experiment protocol](compare/README.md) for all measurements and repeatable commands. The Rust player uses the [original Blood edition](https://github.com/kkondaurov/rebound/tree/2fc5def21d3e11992aa3cde606c03bbb3dc9ff31) as a reference. The patch data and browser host were shared. Neither the Blood compiler nor its WebAssembly module is needed by the Rust player.

## Notices

The numerical kernels in [math.rs](src/math.rs) adapt the small-argument paths from [trig.blood](https://github.com/anomalyco/blood/blob/v0.0.19/std/math/trig.blood) and [exp.blood](https://github.com/anomalyco/blood/blob/v0.0.19/std/math/exp.blood). See [Anomaly's MIT notice](NOTICE.txt) and the [Rust project notice](RUST-MIT.txt). The separate comparison page includes both engines and their notices.
