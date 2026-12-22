//! Prototipo YIN de Solfy. Una instancia WASM por flujo, sin memoria compartida.
#![no_std]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_: &PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

const W: usize = 512;
static mut SAMPLES: [f32; W * 2] = [0.; W * 2];
static mut DIFFERENCES: [f32; W + 1] = [0.; W + 1];

#[no_mangle]
pub extern "C" fn samples() -> *mut f32 {
    core::ptr::addr_of_mut!(SAMPLES).cast()
}

#[no_mangle]
pub extern "C" fn differences() -> *mut f32 {
    core::ptr::addr_of_mut!(DIFFERENCES).cast()
}

#[no_mangle]
pub extern "C" fn yin(low: usize, high: usize) -> usize {
    if low < 2 || high >= W || low > high {
        return 0;
    }
    // SAFETY: búferes distintos, Wasm monohilo, sin callbacks al anfitrión.
    unsafe { minimum(&*core::ptr::addr_of!(SAMPLES), &mut *core::ptr::addr_of_mut!(DIFFERENCES), low, high) }
}

fn minimum(x: &[f32; W * 2], d: &mut [f32; W + 1], low: usize, high: usize) -> usize {
    d[0] = 1.;
    let mut running = 0.;
    for lag in 1..=high + 1 {
        let sum = difference(x, lag);
        running += sum;
        d[lag] = if running > 0. { (sum * lag as f64 / running) as f32 } else { 1. };
        let t = lag - 1;
        if t >= low && (d[t] as f64) < 0.15 && (t == high || d[lag] >= d[t]) {
            return t;
        }
    }
    let mut best = low;
    for t in low..=high {
        if d[t] < d[best] { best = t; }
    }
    if d[best] as f64 >= 0.3 { 0 } else { best }
}

#[cfg(not(four_sums))]
fn difference(x: &[f32; W * 2], lag: usize) -> f64 {
    let mut sum = 0.;
    for j in 0..W {
        let diff = x[j] as f64 - x[j + lag] as f64;
        sum += diff * diff;
    }
    sum
}

// Variante experimental. Cambiar el orden de las sumas puede alterar el redondeo.
#[cfg(four_sums)]
fn difference(x: &[f32; W * 2], lag: usize) -> f64 {
    let mut sums = [0.; 4];
    let a = x[..W].chunks_exact(4);
    let b = x[lag..lag + W].chunks_exact(4);
    for (left, right) in a.zip(b) {
        for i in 0..4 {
            let diff = left[i] as f64 - right[i] as f64;
            sums[i] += diff * diff;
        }
    }
    (sums[0] + sums[1]) + (sums[2] + sums[3])
}
