use rebound::*;
use std::alloc::{GlobalAlloc, Layout, System};
use std::cell::Cell;

// Test binary only. Count heap allocations on this test thread without
// measuring allocation of the input buffers, harness or parallel tests.
struct Meter;
thread_local! {static CALLS:Cell<usize>=const{Cell::new(0)};}
#[global_allocator]
static ALLOC: Meter = Meter;
// SAFETY: the allocator forwards the original pointer and layout unchanged.
// The counter uses constant TLS storage and performs no allocation itself.
unsafe impl GlobalAlloc for Meter {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        CALLS.with(|v| v.set(v.get().wrapping_add(1)));
        unsafe { System.alloc(layout) }
    }
    unsafe fn dealloc(&self, p: *mut u8, layout: Layout) {
        unsafe { System.dealloc(p, layout) }
    }
}

#[test]
fn callback_has_no_allocations_and_is_block_independent() {
    let mut c = Patch::preset(0);
    c.turn(0, 137);
    let mut z = vec![0.0; TAPE];
    let mut clock = START;
    let mut whole = vec![0.0; 24576];
    let before = CALLS.get();
    audio(&c, &mut clock, &mut z, &mut whole, true, 0);
    assert_eq!(CALLS.get() - before, 0);
    z.fill(0.0);
    let mut split = vec![0.0; 24576];
    clock = START;
    let before = CALLS.get();
    for block in split.chunks_exact_mut(256) {
        audio(&c, &mut clock, &mut z, block, true, 0);
    }
    assert_eq!(CALLS.get() - before, 0);
    assert_eq!(whole, split);
    assert_eq!(clock[0], 3);
    assert_eq!(clock[1], (12288 * 137) % UNIT);
    assert!(whole.iter().all(|x| x.is_finite() && x.abs() < 0.97));
    assert!(whole.iter().any(|x| x.abs() > 0.05));
}

#[test]
fn paused_keys_ring_without_advancing() {
    let c = Patch::preset(2);
    let mut z = vec![0.0; TAPE];
    let mut clock = START;
    let mut out = [0.0; 128];
    audio(&c, &mut clock, &mut z, &mut out, false, 0);
    assert!(out.iter().all(|&x| x == 0.0));
    audio(&c, &mut clock, &mut z, &mut out, false, 4);
    assert_eq!(&clock[..2], &START[..2]);
    assert!(out[12].abs() > 0.001);
}

#[test]
fn wav_header_and_duration() {
    let mut c = Patch::preset(2);
    c.turn(0, 180);
    let data = render(&c, Mode::Loop);
    assert_eq!(data.len(), 44 + 512000 * 4);
    assert_eq!(&data[0..4], b"RIFF");
    assert_eq!(&data[8..16], b"WAVEfmt ");
    assert_eq!((data[22], data[34]), (2, 16));
    assert_eq!(&data[24..28], &48000u32.to_le_bytes());
    assert_eq!(&data[36..40], b"data");
    assert_eq!(Mode::Ring.frames(&c), 512000 + 144000);
}
