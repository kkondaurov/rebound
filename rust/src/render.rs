use crate::{LANES, Patch, START, TAPE, Tempo, UNIT, audio};
use std::io::{self, Write};
use std::path::Path;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mode {
    Loop,
    Ring,
    Demo,
}

fn bar_frame(bars: usize, bpm: Tempo) -> usize {
    (bars * 16 * UNIT as usize).div_ceil(bpm.get() as usize)
}

impl Mode {
    fn bars(self) -> usize {
        if self == Self::Demo { 12 } else { 8 }
    }
    pub fn frames(self, patch: &Patch) -> usize {
        bar_frame(self.bars(), patch.tempo()) + if self == Self::Loop { 0 } else { 144_000 }
    }
    pub fn bytes(self, patch: &Patch) -> usize {
        44 + 4 * self.frames(patch)
    }
}

fn header(dst: &mut [u8]) {
    let n = dst.len() as u32;
    dst[..4].copy_from_slice(b"RIFF");
    dst[4..8].copy_from_slice(&(n - 8).to_le_bytes());
    dst[8..16].copy_from_slice(b"WAVEfmt ");
    dst[16..20].copy_from_slice(&16u32.to_le_bytes());
    dst[20..22].copy_from_slice(&1u16.to_le_bytes());
    dst[22..24].copy_from_slice(&2u16.to_le_bytes());
    dst[24..28].copy_from_slice(&48000u32.to_le_bytes());
    dst[28..32].copy_from_slice(&192000u32.to_le_bytes());
    dst[32..34].copy_from_slice(&4u16.to_le_bytes());
    dst[34..36].copy_from_slice(&16u16.to_le_bytes());
    dst[36..40].copy_from_slice(b"data");
    dst[40..44].copy_from_slice(&(n - 44).to_le_bytes());
}

/// Twelve-bar Copper Rain performance, with a bass movement and half-time coda.
fn copper(bar: usize) -> Patch {
    let mut patch = Patch::preset(0);
    let c = &mut patch.0;
    c[8] = [38, 38, 34, 36, 38, 41, 34, 36, 38, 33, 34, 38][bar];
    c[12] = [45, 45, 41, 43, 45, 48, 41, 43, 45, 40, 41, 45][bar];
    if bar < 2 {
        for i in [1, 3, 5, 7, 10, 11] {
            c[11 + 4 * i] = 1;
        }
        c[1] = 39;
        c[3] = 61;
    }
    if bar == 2 || bar == 6 || bar == 10 {
        c[36] = 65;
        c[52] = 77;
    }
    if bar == 3 || bar == 7 {
        c[16] = 48;
        c[20] = 52;
        c[40] = 67;
        c[44] = 70;
    }
    if (4..8).contains(&bar) {
        c[1] = 72;
        c[3] = 52;
        c[45] = 4;
        c[46] = 1;
        c[53] = 8;
        c[54] = 7;
    }
    if bar >= 8 {
        c[3] = 74;
        c[2] = 70;
    }
    if bar == 9 {
        c[20] = 52;
        c[16] = 48;
    }
    if bar >= 10 {
        for i in 0..LANES {
            c[9 + 4 * i] = 16;
            c[10 + 4 * i] = if bar == 11 { (i / 2) as u32 } else { i as u32 };
            if i == 5 || i == 7 || i == 11 {
                c[11 + 4 * i] = 1;
            }
        }
        c[1] = 35;
    }
    patch
}

pub fn record(c: &Patch, mode: Mode, dst: &mut [u8]) -> bool {
    if dst.len() != mode.bytes(c) {
        return false;
    }
    header(dst);
    let total = mode.frames(c);
    let mut cfg = *c;
    let mut z = vec![0.0; TAPE];
    let mut clock = START;
    let mut mix = [0.0; 2048];
    let passes = if mode == Mode::Loop { 2 } else { 1 };
    for pass in 0..passes {
        // Preserve the resonators and the tape head across the loop boundary.
        clock[..2].copy_from_slice(&START[..2]);
        let mut pos = 0;
        for bar in 0..=mode.bars() {
            let play = bar < mode.bars();
            if mode == Mode::Demo && play {
                cfg = copper(bar);
            }
            let end = if play {
                bar_frame(bar + 1, c.tempo())
            } else {
                total
            };
            while pos < end {
                let count = (end - pos).min(1024);
                let block = &mut mix[..2 * count];
                audio(&cfg, &mut clock, &mut z, block, play, 0);
                if pass + 1 == passes {
                    for (j, pair) in block.chunks_exact(2).enumerate() {
                        let t = pos + j;
                        let fade = if mode != Mode::Loop && total - t < 24000 {
                            (total - t) as f32 / 24000.0
                        } else {
                            1.0
                        };
                        for (ch, &sample) in pair.iter().enumerate() {
                            let k = 44 + 4 * t + 2 * ch;
                            let value = (sample * fade * 32767.0).round() as i16;
                            dst[k..k + 2].copy_from_slice(&value.to_le_bytes());
                        }
                    }
                }
                pos += count;
            }
        }
    }
    true
}

pub fn render(c: &Patch, mode: Mode) -> Vec<u8> {
    let mut out = vec![0; mode.bytes(c)];
    assert!(record(c, mode, &mut out));
    out
}

pub fn save(c: &Patch, mode: Mode, path: &Path) -> io::Result<()> {
    let mut file = std::fs::File::create_new(path)?;
    file.write_all(&render(c, mode))
}
