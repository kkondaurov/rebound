//! Two fractional-delay waveguides per note, followed by a stereo echo
//! and four coupled delays. All persistent storage belongs to the caller.
use crate::math::{gain_exp, pow2, sin};
use crate::{LANES, Patch, Tempo};

pub const UNIT: u32 = 720_000;
pub const START: [u32; 3] = [0, UNIT, 0];
pub const TAPE: usize = 196_640;
const RING: usize = 2048;
const ECHO: usize = 49_152;
const ROOM: usize = 180_224;
const FILTER: usize = 196_608;

fn dial(value: u32) -> f32 {
    value.min(100) as f32 * 0.01
}
fn velocity(i: usize, tick: u32) -> f32 {
    let accent = match tick % 8 {
        0 => 1.0,
        4 => 0.92,
        2 | 6 => 0.82,
        _ => 0.72,
    };
    let drift = (tick % 37 + i as u32 * 7) as f32 * 0.43;
    accent * (0.95 + 0.1 * sin(drift))
}

struct Voice {
    tone: f32,
    sustain: f32,
    tick: u32,
    head: usize,
}

impl Voice {
    /// Deflect the string at a particular pick position and retain a little
    /// residual energy. Keep noise deterministic for offline rendering.
    fn strike(&self, ring: &mut [f32], period: usize, v: f32, pick: f32) {
        let tone = self.tone;
        let edge = 0.23 + tone * 0.6;
        let mut seed = 12631 + period as u32 * 23 + (self.tick % 128) * 29;
        let mut last = 0.0;
        let body = (290.0 / period as f32).min(1.0);
        for j in 0..period {
            let t = j as f32 / period as f32;
            let ramp = if t < pick {
                t / pick
            } else {
                (1.0 - t) / (1.0 - pick)
            };
            let sine = sin(std::f32::consts::TAU * t);
            seed = (seed * 117 + 29) % 65521;
            let white = seed as f32 / 32760.5 - 1.0;
            last += (white - last) * edge;
            let scratch = last * (0.1 + 0.79 * tone * tone) * (1.0 - t) * (0.26 + 0.74 * body);
            let ridge = 2.0 * ramp - 1.0;
            let sample = ridge * edge
                + sine * (1.05 - 0.77 * tone)
                + scratch
                + 0.16 * sin(2.0 * std::f32::consts::TAU * t);
            let p = (self.head + RING - period + j) & (RING - 1);
            ring[p] = ring[p] * 0.24 + v * sample;
        }
    }

    fn course(
        &self,
        ring: &mut [f32],
        mix: &mut [f32],
        voice: usize,
        hz: f32,
        level: f32,
        pan: f32,
    ) {
        let samples = 48000.0 / hz;
        let n = samples as usize;
        let frac = samples - n as f32;
        let damp = 0.09 + (1.0 - self.tone) * 0.30;
        let decay = 0.38 + 4.7 * self.sustain * self.sustain;
        let gain = gain_exp(-6.907755 / (decay * hz));
        if level > 0.0 {
            let pick = 0.32 - 0.215 * self.tone + (voice % 5) as f32 * 0.017;
            self.strike(ring, n, level, pick);
        }
        let gl = 0.5 - pan * 0.43;
        let gr = 0.5 + pan * 0.43;
        let start = self.head + RING - n;
        for (j, pair) in mix.chunks_exact_mut(2).enumerate() {
            let r = start + j;
            let a = ring[(r - 2) & (RING - 1)];
            let b = ring[(r - 1) & (RING - 1)];
            let c = ring[r & (RING - 1)];
            let d = ring[(r + 1) & (RING - 1)];
            let x = c + damp * (0.5 * (d + b) - c);
            let y = b + damp * (0.5 * (c + a) - b);
            let wave = gain * (x + frac * (y - x));
            ring[(self.head + j) & (RING - 1)] = wave;
            pair[0] += gl * wave;
            pair[1] += gr * wave;
        }
    }
}

fn limit(x: f32) -> f32 {
    0.96 * x / (1.0 + x * x).sqrt()
}

fn space(z: &mut [f32], mix: &mut [f32], start: usize, bpm: Tempo, amount: f32) {
    let time = (3 * UNIT / bpm.get()) as usize;
    let feedback = 0.49 + 0.37 * amount;
    let mut lp = z[FILTER];
    let mut rp = z[FILTER + 1];
    let mut dc_l = z[FILTER + 2];
    let mut dc_r = z[FILTER + 3];
    for (j, pair) in mix.chunks_exact_mut(2).enumerate() {
        let h = start + j;
        let back = (h + 65536 - time) & 65535;
        let l = pair[0];
        let r = pair[1];
        lp += 0.36 * (z[ECHO + back] - lp);
        rp += 0.36 * (z[ECHO + 65536 + back] - rp);
        z[ECHO + (h & 65535)] = l + rp * 0.39;
        z[ECHO + 65536 + (h & 65535)] = r + lp * 0.39;
        let a = z[ROOM + ((h + 4096 - 1759) & 4095)];
        let b = z[ROOM + 4096 + ((h + 4096 - 2293) & 4095)];
        let c = z[ROOM + 8192 + ((h + 4096 - 2791) & 4095)];
        let d = z[ROOM + 12288 + ((h + 4096 - 3163) & 4095)];
        let w = ROOM + (h & 4095);
        let x = (l + rp * 0.23) * 0.5;
        let y = (r + lp * 0.23) * 0.5;
        let f = feedback * 0.5;
        z[w] = x + (a + b + c + d) * f;
        z[w + 4096] = y + (a - b + c - d) * f;
        z[w + 8192] = -x + (a + b - c - d) * f;
        z[w + 12288] = y + (a - b - c + d) * f;
        let wet_l = l + amount * (rp * 0.48 + 0.34 * (a - c + d));
        let wet_r = r + amount * (lp * 0.48 + 0.34 * (b + c - a));
        dc_l += 0.0025 * (wet_l - dc_l);
        dc_r += 0.0025 * (wet_r - dc_r);
        pair[0] = limit((wet_l - dc_l) * 0.34);
        pair[1] = limit((wet_r - dc_r) * 0.34);
    }
    z[FILTER..FILTER + 4].copy_from_slice(&[lp, rp, dc_l, dc_r]);
}

fn strings(c: &Patch, z: &mut [f32], mix: &mut [f32], v: Voice, onset: bool, fingers: u32) {
    for i in 0..LANES {
        let note = c.0[8 + 4 * i].clamp(28, 90);
        let hz = 440.0 * pow2((note as f32 - 69.0) / 12.0);
        let level = if fingers & (1 << i) != 0 {
            1.05
        } else if onset && c.lane(i).due(v.tick) {
            velocity(i, v.tick)
        } else {
            0.0
        };
        let weight = 1.0 - 0.019 * i as f32;
        let pan = if i < 2 {
            0.0
        } else {
            (i % 5) as f32 * 0.22 - 0.44
        };
        let base = i * 2 * RING;
        v.course(
            &mut z[base..base + RING],
            mix,
            i * 2,
            hz,
            weight * level,
            pan - 0.37,
        );
        v.course(
            &mut z[base + RING..base + 2 * RING],
            mix,
            i * 2 + 1,
            hz * 1.0019,
            weight * level,
            pan + 0.37,
        );
    }
}

/// Process interleaved stereo frames without allocating. The three clock
/// words hold next tick, elapsed units within the tick, and tape position.
pub fn audio(
    c: &Patch,
    clock: &mut [u32; 3],
    z: &mut [f32],
    mix: &mut [f32],
    play: bool,
    fingers: u32,
) {
    mix.fill(0.0);
    if z.len() < TAPE {
        return;
    }
    let bpm = c.tempo();
    let step = bpm.get();
    let start = (clock[2] & 65535) as usize;
    let total = mix.len() / 2;
    let mut pos = 0;
    while pos < total {
        let onset = play && clock[1] >= UNIT;
        let tick = clock[0];
        if onset {
            clock[1] %= UNIT;
            clock[0] = tick.wrapping_add(1);
        }
        let frames = if play {
            (total - pos).min((UNIT - clock[1]).div_ceil(step) as usize)
        } else {
            total - pos
        };
        let keys = if pos == 0 { fingers } else { 0 };
        let v = Voice {
            tone: dial(c.0[1]),
            sustain: dial(c.0[2]),
            tick,
            head: start + pos,
        };
        strings(c, z, &mut mix[2 * pos..2 * (pos + frames)], v, onset, keys);
        if play {
            clock[1] += frames as u32 * step;
        }
        pos += frames;
    }
    space(z, mix, start, bpm, dial(c.0[3]));
    clock[2] = ((start + total) & 65535) as u32;
}
