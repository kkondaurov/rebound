//! Explore the *actual* editing rule. Breadth-first traversal makes the first
//! invalid path a shortest one. The intentionally stale branch is test-only.
use rebound::{Edit, LANES, Lane, Patch};
use std::collections::{HashSet, VecDeque};

fn valid(s: Lane) -> bool {
    (2..=16).contains(&s.period)
        && s.offset < s.period
        && (0..s.period).filter(|&t| s.due(t)).count() == usize::from(!s.muted)
}

fn explore(broken: bool) -> Result<(usize, usize, usize), Vec<Edit>> {
    let start = Lane {
        period: 8,
        offset: 0,
        muted: false,
    };
    let mut seen = HashSet::from([start]);
    let mut queue = VecDeque::from([(start, Vec::<Edit>::new())]);
    let (mut edges, mut depth) = (0, 0);
    while let Some((state, path)) = queue.pop_front() {
        if !valid(state) {
            return Err(path);
        }
        let actions = [Edit::Earlier, Edit::Later, Edit::Mute]
            .into_iter()
            .chain((2..=16).map(Edit::Length));
        for edit in actions {
            edges += 1;
            // Match verify: include generated edges to already visited states.
            depth = depth.max(path.len() + 1);
            let mut next = state.changed(edit);
            if broken && matches!(edit, Edit::Length(_)) {
                next.offset = state.offset;
            }
            if seen.insert(next) {
                let mut trace = path.clone();
                trace.push(edit);
                queue.push_back((next, trace));
            }
        }
    }
    Ok((seen.len(), edges, depth))
}

#[test]
fn all_lane_settings() {
    assert_eq!(explore(false), Ok((270, 4860, 5)));
}
#[test]
fn shortest_counterexample() {
    assert_eq!(explore(true), Err(vec![Edit::Earlier, Edit::Length(2)]));
}

#[test]
fn seeded_edit_sequences() {
    for seed in 0..1024u32 {
        let mut x = seed;
        let mut pick = |limit| {
            x = x.wrapping_mul(1664525).wrapping_add(1013904223);
            ((x >> 8) % limit) as usize
        };
        let mut c = Patch::preset(pick(5) as i32);
        let i = pick(LANES as u32);
        for _ in 0..pick(25) {
            c.edit(
                i,
                match pick(4) {
                    0 => Edit::Length(pick(25) as u32),
                    1 => Edit::Later,
                    2 => Edit::Earlier,
                    _ => Edit::Mute,
                },
            );
        }
        let s = c.lane(i);
        let start = pick(1000) as u32;
        let hits = (0..s.period).filter(|&t| s.due(t + start)).count();
        assert_eq!(hits, usize::from(!s.muted), "seed {seed}");
    }
}
