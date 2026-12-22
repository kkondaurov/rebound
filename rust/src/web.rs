//! ABI for the bundled, single-threaded JavaScript host. It allocates a fixed
//! set of numeric buffers once per Wasm instance, before making typed views.
//! The editor, worklet and export worker never share their memories.
//!
//! Safety contract for all exports: the host passes initialized, aligned,
//! live ranges from rb_alloc, in units of the declared element type, with
//! no overlap or concurrent access. A fixed-size argument needs its entire
//! array. The length words preserve the original panel's slice ABI.
//! The host drops the whole instance to release these buffers.
use crate::*;
use std::mem::size_of;

#[unsafe(no_mangle)]
pub extern "C" fn rb_alloc(bytes: usize, align: usize) -> *mut u8 {
    if bytes == 0 || bytes > 16 * 1024 * 1024 || align != 16 {
        return std::ptr::null_mut();
    }
    vec![0u128; bytes.div_ceil(16)].leak().as_mut_ptr().cast()
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_words() -> usize {
    WORDS
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_tape_words() -> usize {
    TAPE
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_history_words() -> usize {
    size_of::<History>() / size_of::<u32>()
}

#[unsafe(no_mangle)]
pub extern "C" fn rb_patch(c: &mut Patch, _: usize, bank: i32) {
    *c = Patch::preset(bank);
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_factory(c: &Patch, _: usize, dials: &mut [u32; 4], _: usize) -> u32 {
    let original = Patch::preset(c.0[4] as i32);
    dials.copy_from_slice(&original.0[..4]);
    (original != *c) as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_remember(c: &Patch, _: usize, h: &mut History, _: usize) -> u32 {
    h.remember(c)
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_undo(c: &mut Patch, _: usize, h: &mut History, _: usize) -> u32 {
    h.undo(c)
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_edit(c: &mut Patch, _: usize, index: usize, op: u32, value: u32) {
    let edit = match op {
        0 => Edit::Length(value),
        1 => Edit::Later,
        2 => Edit::Earlier,
        _ => Edit::Mute,
    };
    c.edit(index, edit);
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_vary(c: &mut Patch, _: usize, entropy: &[u32; 24], _: usize) {
    c.vary(entropy);
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_turn(c: &mut Patch, _: usize, knob: usize, value: i32) -> u32 {
    c.turn(knob, value) as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_drag(origin: u32, pixels: f64, fine: u32) -> i32 {
    drag(origin, pixels, fine != 0)
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_audible(c: &Patch, _: usize) -> u32 {
    c.audible() as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn rb_grain(pixels: *mut u8, n: usize) {
    // SAFETY: the editor supplies the full RGBA image allocated at startup.
    grain(unsafe { std::slice::from_raw_parts_mut(pixels, n) });
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_mark(height: f64, n: u32) -> f64 {
    mark(height, n)
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_length(height: f64, y: f64) -> u32 {
    throw_length(height, y)
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_tick(c: &Patch, _: usize, step: f64, lag: f64) -> f64 {
    visual_tick(step, lag, c.tempo())
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_ball(
    c: &Patch,
    _: usize,
    out: &mut [f64; 5],
    _: usize,
    i: usize,
    tick: f64,
    height: f64,
    now: f64,
    hit: f64,
    play: u32,
    held: u32,
) {
    if i < LANES {
        *out = ball(c, i, tick, height, now, hit, play != 0, held != 0);
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_reset(k: &mut [u32; 3], _: usize, z: &mut [f32; TAPE], _: usize) {
    *k = START;
    z.fill(0.0);
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_position(k: &[u32; 3], _: usize) -> f64 {
    k[0] as f64 - 1.0 + k[1] as f64 / UNIT as f64
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_audio(
    c: &Patch,
    _: usize,
    k: &mut [u32; 3],
    _: usize,
    z: &mut [f32; TAPE],
    _: usize,
    mix: *mut f32,
    n: usize,
    go: u32,
    fingers: u32,
) {
    // SAFETY: Rack passes the active prefix of its stereo output allocation.
    let samples = unsafe { std::slice::from_raw_parts_mut(mix, n) };
    audio(c, k, z, samples, go != 0, fingers);
}
fn mode(flag: u32) -> Option<Mode> {
    match flag {
        0 => Some(Mode::Loop),
        1 => Some(Mode::Ring),
        _ => None,
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_size(c: &Patch, _: usize, flag: u32) -> usize {
    mode(flag).map_or(0, |m| m.bytes(c))
}
#[unsafe(no_mangle)]
pub extern "C" fn rb_record(c: &Patch, _: usize, flag: u32, dst: *mut u8, n: usize) -> u32 {
    let Some(m) = mode(flag) else {
        return 0;
    };
    if n != m.bytes(c) {
        return 0;
    }
    // SAFETY: the fresh export instance reserves rb_size bytes for this call.
    let output = unsafe { std::slice::from_raw_parts_mut(dst, n) };
    record(c, m, output) as u32
}
