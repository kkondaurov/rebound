//! Fixed layout shared with the panel. Keeping the words in one value makes
//! an edit snapshot cheap and ensures that undo includes every control.
pub const WORDS: usize = 56;
pub const LANES: usize = 12;
const HISTORY: usize = 60;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Tempo(u32);

impl Tempo {
    pub fn new(value: u32) -> Option<Self> {
        (48..=180).contains(&value).then_some(Self(value))
    }
    pub const fn get(self) -> u32 {
        self.0
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Hash)]
pub struct Lane {
    pub period: u32,
    pub offset: u32,
    pub muted: bool,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Edit {
    Length(u32),
    Later,
    Earlier,
    Mute,
}

impl Lane {
    pub fn changed(self, edit: Edit) -> Self {
        match edit {
            Edit::Length(n) => {
                let period = n.clamp(2, 16);
                let offset = self.offset % period;
                Self {
                    period,
                    offset,
                    muted: false,
                }
            }
            Edit::Later => Self {
                offset: (self.offset + 1) % self.period,
                ..self
            },
            Edit::Earlier => Self {
                offset: (self.offset + self.period - 1) % self.period,
                ..self
            },
            Edit::Mute => Self {
                muted: !self.muted,
                ..self
            },
        }
    }
    pub fn due(self, tick: u32) -> bool {
        !self.muted && tick % self.period == self.offset
    }
    pub fn flight(self, tick: f64) -> f64 {
        let t = (tick - self.offset as f64) / self.period as f64;
        let phase = t - t.floor();
        4.0 * phase * (1.0 - phase)
    }
}

#[repr(transparent)]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Patch(pub [u32; WORDS]);

struct Score {
    knobs: [u32; 4],
    notes: [u32; LANES],
    periods: [u32; LANES],
    offsets: [u32; LANES],
}

const SCORES: [Score; 5] = [
    // Copper Rain — a pedal D and a descending high answer.
    Score {
        knobs: [104, 60, 53, 38],
        notes: [38, 45, 50, 53, 57, 60, 62, 64, 65, 69, 72, 76],
        periods: [8, 8, 4, 16, 8, 16, 8, 12, 16, 6, 16, 12],
        offsets: [0, 6, 2, 3, 5, 10, 4, 9, 7, 1, 13, 11],
    },
    // Glasshouse — a slow wheel of interlocking prime lengths.
    Score {
        knobs: [68, 32, 89, 84],
        notes: [36, 43, 48, 55, 59, 62, 64, 67, 71, 74, 79, 83],
        periods: [16, 12, 9, 8, 13, 15, 11, 7, 16, 10, 14, 13],
        offsets: [0, 8, 3, 4, 6, 11, 9, 2, 14, 1, 7, 5],
    },
    // Night Freight — a short, insistent low E.
    Score {
        knobs: [128, 85, 19, 21],
        notes: [28, 35, 40, 43, 47, 50, 52, 55, 59, 62, 64, 67],
        periods: [4, 8, 4, 8, 4, 16, 8, 16, 8, 12, 16, 16],
        offsets: [0, 7, 2, 5, 3, 12, 2, 10, 6, 9, 3, 15],
    },
    // Lanterns — a pentatonic cascade.
    Score {
        knobs: [86, 47, 62, 56],
        notes: [41, 48, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74],
        periods: [12, 8, 6, 12, 8, 4, 12, 8, 6, 8, 12, 16],
        offsets: [0, 4, 2, 7, 3, 1, 5, 6, 4, 7, 9, 11],
    },
    // Black Ice — open fifths, then each string falls out of lock.
    Score {
        knobs: [112, 75, 43, 67],
        notes: [33, 40, 45, 52, 57, 59, 60, 64, 67, 71, 76, 79],
        periods: [8, 12, 8, 7, 6, 5, 4, 5, 6, 7, 8, 9],
        offsets: [0, 6, 4, 1, 2, 3, 0, 2, 4, 6, 1, 8],
    },
];

impl Patch {
    pub fn preset(bank: i32) -> Self {
        let i = bank.rem_euclid(SCORES.len() as i32) as usize;
        let s = &SCORES[i];
        let mut patch = Self([0; WORDS]);
        patch.0[..4].copy_from_slice(&s.knobs);
        patch.0[4] = i as u32;
        for (j, chunk) in patch.0[8..].chunks_exact_mut(4).enumerate() {
            chunk.copy_from_slice(&[s.notes[j], s.periods[j], s.offsets[j], 0]);
        }
        patch
    }
    pub fn tempo(&self) -> Tempo {
        Tempo::new(self.0[0]).unwrap_or(Tempo(96))
    }
    pub fn lane(&self, i: usize) -> Lane {
        let k = 8 + 4 * i;
        let period = self.0[k + 1].clamp(2, 16);
        Lane {
            period,
            offset: self.0[k + 2] % period,
            muted: self.0[k + 3] != 0,
        }
    }
    fn put(&mut self, i: usize, s: Lane) {
        let at = 9 + i * 4;
        self.0[at..at + 3].copy_from_slice(&[s.period, s.offset, s.muted as u32]);
    }
    pub fn edit(&mut self, i: usize, edit: Edit) {
        if i < LANES {
            self.put(i, self.lane(i).changed(edit));
        }
    }
    pub fn vary(&mut self, entropy: &[u32; 24]) {
        const POOL: [u32; 12] = [4, 6, 8, 8, 8, 10, 12, 12, 14, 16, 16, 16];
        for i in 1..LANES {
            let period = POOL[(entropy[i] % 12) as usize];
            self.put(
                i,
                Lane {
                    period,
                    offset: entropy[i + 12] % period,
                    muted: false,
                },
            );
        }
    }
    pub fn turn(&mut self, knob: usize, value: i32) -> bool {
        let n = match knob {
            0 => value.clamp(48, 180),
            1..=3 => value.clamp(0, 100),
            _ => return false,
        } as u32;
        let changed = self.0[knob] != n;
        self.0[knob] = n;
        changed
    }
    pub fn audible(&self) -> bool {
        (0..LANES).any(|i| !self.lane(i).muted)
    }
}

pub fn drag(origin: u32, pixels: f64, fine: bool) -> i32 {
    let delta = pixels.clamp(-4096.0, 4096.0) * if fine { 0.15 } else { 0.69 };
    origin.min(180) as i32 + (delta + 0.5).floor() as i32
}

#[repr(C)]
pub struct History {
    next: u32,
    count: u32,
    entries: [Patch; HISTORY],
}

impl Default for History {
    fn default() -> Self {
        Self {
            next: 0,
            count: 0,
            entries: [Patch([0; WORDS]); HISTORY],
        }
    }
}

impl History {
    pub fn remember(&mut self, c: &Patch) -> u32 {
        let slot = self.next as usize % HISTORY;
        if self.count != 0 && self.entries[(slot + HISTORY - 1) % HISTORY] == *c {
            return self.count;
        }
        self.entries[slot] = *c;
        self.next = ((slot + 1) % HISTORY) as u32;
        self.count = (self.count.min(HISTORY as u32) + 1).min(HISTORY as u32);
        self.count
    }
    pub fn undo(&mut self, c: &mut Patch) -> u32 {
        self.count = self.count.min(HISTORY as u32);
        while self.count > 0 {
            self.next = ((self.next as usize % HISTORY + HISTORY - 1) % HISTORY) as u32;
            self.count -= 1;
            let prior = self.entries[self.next as usize];
            if prior != *c {
                *c = prior;
                break;
            }
        }
        self.count
    }
}

pub fn mark(height: f64, n: u32) -> f64 {
    height - 22.0 - (height - 60.0) * n as f64 / 16.0
}
pub fn throw_length(height: f64, y: f64) -> u32 {
    if height <= 60.0 {
        return 2;
    }
    let n = (mark(height, 0) - y) * 16.0 / (height - 60.0);
    (n.clamp(2.0, 16.0) + 0.5).floor() as u32
}
pub fn visual_tick(step: f64, lag: f64, bpm: Tempo) -> f64 {
    (step + lag.clamp(-0.09, 0.05) * bpm.get() as f64 / 15.0).max(0.0)
}

/// Output order is the Canvas host's y, trail, peak, light and vibration.
#[allow(clippy::too_many_arguments)]
pub fn ball(
    c: &Patch,
    i: usize,
    tick: f64,
    height: f64,
    now: f64,
    hit: f64,
    playing: bool,
    held: bool,
) -> [f64; 5] {
    let s = c.lane(i);
    let floor = mark(height, 0);
    let peak = mark(height, s.period);
    let h = floor - peak;
    let elapsed = tick - s.offset as f64;
    let phase = elapsed - (elapsed / s.period as f64).floor() * s.period as f64;
    let mut y = if s.muted {
        floor - 1.0
    } else if held {
        peak
    } else {
        floor - h * s.flight(tick)
    };
    let power = if playing && !held && !s.muted {
        (1.0 - phase / (c.tempo().get() as f64 * 0.009)).max(0.0)
    } else {
        0.0
    };
    let manual = (1.0 - (now - hit) / 145.0).clamp(0.0, 1.0);
    if manual > 0.0 && (!playing || s.muted) {
        y -= (manual * std::f64::consts::PI).sin() * (h * 0.45).min(30.0);
    }
    let trail = if s.muted {
        y
    } else if held {
        floor - 1.0
    } else if phase < 0.96 {
        floor
    } else {
        floor - h * s.flight(tick - 0.96)
    };
    let light = power.max(manual);
    [y, trail, peak, light, (now * 0.15).sin() * light * 5.0]
}

pub fn grain(pixels: &mut [u8]) {
    let mut m = 3863u64;
    for rgba in pixels.chunks_exact_mut(4) {
        m = (m * 16807) % 2147483647;
        let v = m as u8;
        rgba.copy_from_slice(&[v, v, v, 255]);
    }
}
