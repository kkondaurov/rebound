//! Rebound's native and WebAssembly engines. Only the WebAssembly host
//! interface deals in foreign memory.
#![deny(unsafe_code)]

mod math;
mod panel;
mod render;
mod strings;
#[cfg(target_arch = "wasm32")]
#[allow(unsafe_code)]
mod web;

pub use panel::{
    Edit, History, LANES, Lane, Patch, Tempo, WORDS, ball, drag, grain, mark, throw_length,
    visual_tick,
};
pub use render::{Mode, record, render, save};
pub use strings::{START, TAPE, UNIT, audio};
