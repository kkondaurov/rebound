# Rebound comparison protocol

[Run the interactive comparison](https://kkondaurov.github.io/rebound/compare/) or open the [standalone HTML file](../../docs/compare/index.html) locally.

Rust came second, with working scores, a panel, tests and a sound to match. Writing time would mix design work with implementation, so the comparison excludes time to finish. Both editions use a native renderer and a Wasm engine. They share the browser panel, with different allocator names and engine labels. Each player calls only its own engine.

## Results

Apple M2 Max, macOS arm64, Blood 0.0.19, Rust 1.91.1, Node 26.5.0. These are medians in milliseconds. Each engine has a different implementation and toolchain. Treat these numbers as results for these two builds.

| Operation | Blood | Rust | Paired rounds |
| --- | ---: | ---: | ---: |
| First check, fresh project cache | 773.0 | 155.7 | 4 |
| Check without changes | 12.4 | 60.0 | 10 |
| Check after a velocity edit | 48.8 | 124.8 | 10 |
| Run engine tests after that check | 2103.8 | 1734.7 | 10 |
| Native render of all five loops | 752.4 | 420.2 | 10 |
| Wasm render of all five loops | 689.4 | 552.4 | 10 |

The uncompressed Wasm files were 37,291 and 40,159 bytes. With gzip level 9 they were 17,178 and 19,152 bytes. Native executable sizes include platform and runtime overhead.

The comparisons cover five eight-bar loops (4,855,935 stereo frames), five cold starts (5,575,935) and the twelve-bar native demo (1,473,231). All matched byte for byte. The default Rust math library initially led to 45,609 differing samples out of 9,711,870 individual 16-bit loop samples. The maximum absolute difference was one. The final Rust path matches intermediate rounding by adapting the relevant numerical algorithms. No audio data or results were substituted for computation.

The model check reached 270 states and 4,860 transitions for one lane. Both implementations found the two-step counterexample with a deliberately broken rule. From offset 0 at length 8, move earlier to offset 7 and shorten to length 2. Leaving the offset at 7 makes the note unreachable. The graph depth includes the last generated edges that revisit known states. The checks cover that model only.

## Repeat the measurements

Build the [Blood edition](../../README.md#build-blood) with `blood run` from the repository root and the [Rust edition](../README.md#build-and-test) with `cargo run --release --bin studio` from `rust/`. The original measurements used the [Blood reference commit](https://github.com/kkondaurov/rebound/tree/2fc5def21d3e11992aa3cde606c03bbb3dc9ff31), the toolchain binaries directly on PATH, the default Cargo output directory and `BLOOD_CALLS=0`. The Node scripts use only built-in modules.

Run these from the Rust crate. The last command prints the medians, median absolute deviations, minima and maxima of the new measurements. Run `node compare/summary.cjs` to summarize the included data instead.

```sh
mkdir -p target/comparison
node compare/workflow.cjs .. > target/comparison/workflow.json
node compare/renders.cjs .. > target/comparison/renders.json
node compare/behavior.cjs .. > target/comparison/behavior.json
node compare/guards.cjs .. > target/comparison/guards.json
node compare/math.cjs .. > target/comparison/math.json
node compare/summary.cjs target/comparison
```

* [Workflow](workflow.cjs) uses disposable project copies with dependencies fetched first. It alternates which compiler goes first. The same 0.911 through 0.920 velocity edits are made in both. The check runs before the timed test command. The first-check timings include tool initialization and different package layouts. Neither the OS caches nor the compiler installations are cleared.
* The test workflow times the usual development profiles, including builds, process startup, and any test reuse. Blood runs its ordinary suite and a separate 1,024-seed command because the seeded mode skips the ordinary tests. Cargo runs the three integration suites, with 1,024 generated cases inside a test. Both exercise 15 named engine tests. The algorithms used for generated inputs differ. The timings are for the workflows, not isolated assertions.
* [Rendering](renders.cjs) alternates order by patch and round. It drops two warm-up rounds. Each observation sums five process times for native or five render calls in the Node Wasm runtime. Native includes startup and WAV writing. Wasm uses precompiled modules, fresh instances and preallocated destinations. Both include the engine's own working allocations. Byte comparisons are outside the timer. No CPU pinning.
* [Live behavior](behavior.cjs) runs exactly the same 1,024 input sequences through both Wasm modules. It checks all 20,480 states, clocks, output blocks, manual keys, dials, history and preset changes. All 7,228,131 interleaved stereo frames agreed before quantization. Maximum absolute difference in the sampled drawing coordinates was below 1e-14.
* [Guards](guards.cjs) first verifies a passing baseline in scratch projects. It inserts a file read in the velocity function, checks compilation only, and restores the code. A second mutation copies the output buffer. Both checks accept it. Each project's test detects the allocation. Each passes again after restoration.
* [Math](math.cjs) rebuilds the optional standard-math path in a temporary directory and compares both output variants to the native reference.
* [Player report](report.cjs) bundles the two modules and recorded data into a standalone test. Rebuild with `node compare/report.cjs ..` from `rust/` for these specific versions. This refreshes `docs/compare/index.html`. Its narrative describes this run.

[Raw results](data/) contain the observations and fault diagnostics. The benchmark and test scripts create temporary directories for their own files. They leave the source projects untouched.
