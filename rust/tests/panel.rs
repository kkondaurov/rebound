use rebound::*;

#[test]
fn patches_and_flights() {
    for bank in 0..5 {
        let c = Patch::preset(bank);
        assert!(Tempo::new(c.0[0]).is_some());
        for i in 0..LANES {
            let s = c.lane(i);
            assert_eq!(s.period, c.0[9 + 4 * i]);
            assert_eq!(s.offset, c.0[10 + 4 * i]);
            for t in 0..32 {
                let h = s.flight(t as f64);
                assert!((0.0..=1.0).contains(&h));
                assert_eq!(s.due(t), h == 0.0);
            }
        }
    }
}
#[test]
fn flashes_match_landings() {
    for bank in 0..5 {
        let c = Patch::preset(bank);
        for i in 0..LANES {
            let s = c.lane(i);
            for t in 0..32 {
                let [y, trail, peak, light, _] =
                    ball(&c, i, t as f64, 300.0, 1000.0, 0.0, true, false);
                assert_eq!(light == 1.0, s.due(t));
                if s.due(t) {
                    assert_eq!((trail, y), (278.0, 278.0));
                }
                assert_eq!(peak, mark(300.0, s.period));
            }
        }
    }
}
#[test]
fn tempo_bounds() {
    for t in [0, 47, 181] {
        assert!(Tempo::new(t).is_none());
    }
    for t in [48, 180] {
        assert_eq!(Tempo::new(t).unwrap().get(), t);
    }
}
#[test]
fn dial_limits_defaults_and_mute() {
    let mut c = Patch::preset(0);
    assert_eq!(drag(60, 40.0, false), 88);
    assert_eq!(drag(60, 40.0, true), 66);
    assert!(c.turn(0, -20));
    assert_eq!(c.0[0], 48);
    assert!(!c.turn(0, 17));
    assert!(c.turn(0, 200));
    assert_eq!(c.0[0], 180);
    assert!(c.turn(1, 200));
    assert_eq!(c.0[1], 100);
    assert_eq!(Patch::preset(c.0[4] as i32).0[1], 60);
    assert!(c.audible());
    for i in 0..LANES {
        c.edit(i, Edit::Mute);
    }
    assert!(!c.audible());
}
#[test]
fn undo_skips_noops_and_crosses_patches() {
    let mut h = History::default();
    let mut c = Patch::preset(0);
    let initial = c;
    assert_eq!(h.remember(&c), 1);
    assert_eq!(h.remember(&c), 1);
    for n in 2..12 {
        c.edit(0, Edit::Length(n));
    }
    let changed = c;
    assert_eq!(h.remember(&c), 2);
    c = Patch::preset(2);
    assert_eq!(h.remember(&c), 3);
    assert_eq!(h.undo(&mut c), 1);
    assert_eq!(c, changed);
    assert_eq!(h.undo(&mut c), 0);
    assert_eq!(c, initial);
    assert_eq!(h.undo(&mut c), 0);
    assert_eq!(c, initial);
}
#[test]
fn undo_ring_wraps() {
    let mut h = History::default();
    let mut c = Patch::preset(0);
    for n in 0..80 {
        c.0[1] = n;
        h.remember(&c);
    }
    c.0[1] = 80;
    for n in 0..60 {
        assert_eq!(h.undo(&mut c), 59 - n);
        assert_eq!(c.0[1], 79 - n);
    }
    assert_eq!(h.undo(&mut c), 0);
    assert_eq!(c.0[1], 20);
}
#[test]
fn pointer_round_trip() {
    for h in [160.0, 277.25, 454.0] {
        for n in 2..=16 {
            assert_eq!(throw_length(h, mark(h, n)), n);
        }
        assert_eq!(throw_length(h, h), 2);
        assert_eq!(throw_length(h, -50.0), 16);
    }
    assert_eq!(throw_length(0.0, 0.0), 2);
}
#[test]
fn bounded_visual_clock() {
    let t = Tempo::new(120).unwrap();
    assert_eq!(visual_tick(0.0, -0.03, t), 0.0);
    assert_eq!(visual_tick(3.0, -0.025, t), 2.8);
    assert_eq!(visual_tick(3.0, 1.0, t), 3.4);
}
#[test]
fn manual_plucks() {
    let mut c = Patch::preset(0);
    let held = ball(&c, 0, 0.0, 300.0, 500.0, 0.0, true, true);
    assert_eq!(held[0], held[2]);
    assert_eq!(held[3], 0.0);
    c.edit(0, Edit::Mute);
    let dark = ball(&c, 0, 0.0, 300.0, 500.0, 0.0, true, false);
    assert_eq!(dark[3], 0.0);
    assert_eq!(dark[0], 277.0);
    let plucked = ball(&c, 0, 0.0, 300.0, 572.5, 500.0, true, false);
    assert_eq!(plucked[3], 0.5);
    assert!(plucked[0] < dark[0]);
    assert_eq!(plucked[0], plucked[1]);
}
