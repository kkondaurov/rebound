//! Reproduce the reference instrument's f32 operation order, including
//! intermediate rounding. Adapted from Anomaly's Blood v0.0.19 std/math
//! (trig.blood and exp.blood) under the MIT license. See NOTICE.txt.
//! These are private DSP kernels restricted to the ranges Rebound uses.
#![allow(clippy::excessive_precision)]

#[cfg(feature = "std-math")]
pub(super) fn sin(x: f32) -> f32 {
    x.sin()
}
#[cfg(feature = "std-math")]
pub(super) fn gain_exp(x: f32) -> f32 {
    x.exp()
}
#[cfg(feature = "std-math")]
pub(super) fn pow2(x: f32) -> f32 {
    2.0_f32.powf(x)
}

#[cfg(not(feature = "std-math"))]
pub(super) fn pow2(x: f32) -> f32 {
    2.0_f64.powf(f64::from(x)) as f32
}

#[cfg(not(feature = "std-math"))]
pub(super) fn sin(x: f32) -> f32 {
    debug_assert!((0.0..50.0).contains(&x));
    if x < 1.0 / 4096.0 {
        return x;
    }
    let q = (x * std::f32::consts::FRAC_2_PI + 0.5) as u32;
    let k = q as f32;
    let r = ((x - k * 1.570_312_5) - k * 0.000_483_751_296_997_070_312_5)
        - k * 0.000_000_075_497_899_548_918_82;
    let z = r * r;
    let y = if q & 1 == 0 {
        let hi = z * 0.008_333_333_3 - 0.166_666_67;
        let lo = z * 0.000_002_755_731_9 - 0.000_198_412_7;
        r + (r * z) * (z * z * lo + hi)
    } else {
        let hi = z * 0.041_666_668 - 0.5;
        let mid = 0.000_024_801_587 - z * 0.000_000_275_573_19;
        let lo = z * mid - 0.001_388_888_9;
        1.0 + z * (z * z * lo + hi)
    };
    if q & 2 == 0 { y } else { -y }
}

#[cfg(not(feature = "std-math"))]
pub(super) fn gain_exp(x: f32) -> f32 {
    debug_assert!((-0.45..0.0).contains(&x));
    let k = (x * std::f32::consts::LOG2_E - 0.5) as i32;
    let r = (x - k as f32 * 0.693_145_751_953_125) - k as f32 * 0.000_001_428_606_765_330_187;
    let r2 = r * r;
    let a = 1.0 + r;
    let b = r * 0.166_666_67 + 0.5;
    let c = r * 0.008_333_333_3 + 0.041_666_668;
    let d = r * 0.000_198_412_7 + 0.001_388_888_9;
    let p = r2 * (r2 * (r2 * d + c) + b) + a;
    if k == 0 { p } else { p * 0.5 }
}
