#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p build
cd rebound
blood --version
blood pkg fetch
blood check
blood lint engine.blood engine_tests.blood strings.blood strings_tests.blood render.blood web.blood model_tests.blood
blood test --show-output
blood test -k 'each unmuted' --seeds 1024
blood build --release -o ../build/rebound
blood build rebound --target wasm32 --release --emit cdylib -o ../build/rebound.wasm
cd ..
python3 panel/pack.py build/rebound.wasm build/Rebound.html
printf '%s\n' 'Open build/Rebound.html to play.'
