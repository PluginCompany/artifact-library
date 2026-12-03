#!/usr/bin/env python3
"""Procedural studio-quality soundtrack & UI SFX generator for artifact-showcase.

Pure Python 3 stdlib only (math, struct, wave, array, random, pathlib).
Outputs 48,000 Hz, 16-bit PCM mono WAV files normalized cleanly to -3.0 dBFS:
  - media/soundtrack.wav  (44.00 s, 120 BPM, 7-scene cue map)
  - media/click.wav       (0.09 s)
  - media/pop.wav         (0.14 s)
  - media/whoosh.wav      (0.38 s)
  - media/chime.wav       (0.65 s)
"""

from __future__ import annotations

from array import array
import math
from pathlib import Path
import random
import struct
import wave

SR = 48_000
TWO_PI = 2.0 * math.pi
TARGET_DBFS = -3.0
TARGET_PEAK = 10.0 ** (TARGET_DBFS / 20.0)  # ~0.70795 (< 0.92, zero clipping)

BPM = 120.0
BEAT = 60.0 / BPM  # 0.50 s
EIGHTH = BEAT / 2.0  # 0.25 s
SIXTEENTH = BEAT / 4.0  # 0.125 s

DURATION = 44.0
TOTAL_SAMPLES = int(round(DURATION * SR))

# Exact equal-temperament note frequencies (A4 = 440 Hz)
_NOTE_OFFSETS = {
    "C": -9, "C#": -8, "Db": -8,
    "D": -7, "D#": -6, "Eb": -6,
    "E": -5,
    "F": -4, "F#": -3, "Gb": -3,
    "G": -2, "G#": -1, "Ab": -1,
    "A": 0,  "A#": 1,  "Bb": 1,
    "B": 2,
}


def note_hz(name: str) -> float:
    """Convert scientific pitch name like 'C4', 'F#3', 'Bb2' to Hz."""
    if len(name) >= 3 and name[1] in ("#", "b"):
        pitch, octave = name[:2], int(name[2:])
    else:
        pitch, octave = name[0], int(name[1:])
    semis = _NOTE_OFFSETS[pitch] + (octave - 4) * 12
    return 440.0 * (2.0 ** (semis / 12.0))


def clamp(v: float, lo: float, hi: float) -> float:
    if v < lo:
        return lo
    if v > hi:
        return hi
    return v


def smoothstep(t: float) -> float:
    t = clamp(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def make_buf(n: int) -> array:
    return array("d", [0.0]) * n


# ---------------------------------------------------------------------------
# Building-block DSP primitives (fast, pure Python float64)
# ---------------------------------------------------------------------------

def add_pad_voice(
    buf: array,
    t_start: float,
    t_end: float,
    freq: float,
    amp: float,
    fade_in: float = 0.35,
    fade_out: float = 0.45,
    detune_cents: float = 4.0,
    phase_seed: float = 0.0,
) -> None:
    """Render a warm analog-detuned pad voice (2 detuned twins + soft 2nd/3rd harmonics)."""
    n_total = len(buf)
    i0 = max(0, int(round(t_start * SR)))
    i1 = min(n_total, int(round(t_end * SR)))
    length = i1 - i0
    if length <= 0:
        return

    fi = max(1, int(round(fade_in * SR)))
    fo = max(1, int(round(fade_out * SR)))
    if fi + fo > length:
        scale = length / float(fi + fo)
        fi = max(1, int(fi * scale))
        fo = max(1, int(fo * scale))

    det = 2.0 ** (detune_cents / 1200.0)
    f1 = freq * det
    f2 = freq / det
    f_h2 = freq * 2.0
    f_h3 = freq * 3.0

    # Coupled-form phasors (4 mul, 2 add per oscillator -> super fast & pure)
    w1 = TWO_PI * f1 / SR
    c1, s1 = math.cos(w1), math.sin(w1)
    x1, y1 = math.cos(phase_seed), math.sin(phase_seed)

    w2 = TWO_PI * f2 / SR
    c2, s2 = math.cos(w2), math.sin(w2)
    x2, y2 = math.cos(phase_seed + 1.9), math.sin(phase_seed + 1.9)

    wh2 = TWO_PI * f_h2 / SR
    ch2, sh2 = math.cos(wh2), math.sin(wh2)
    xh2, yh2 = math.cos(phase_seed * 0.7 + 0.5), math.sin(phase_seed * 0.7 + 0.5)

    wh3 = TWO_PI * f_h3 / SR
    ch3, sh3 = math.cos(wh3), math.sin(wh3)
    xh3, yh3 = math.cos(phase_seed * 1.3 + 2.1), math.sin(phase_seed * 1.3 + 2.1)

    # Gentle slow breath LFO (~0.28 Hz)
    wl = TWO_PI * (0.24 + (phase_seed % 0.14)) / SR
    cl, sl = math.cos(wl), math.sin(wl)
    xl, yl = 1.0, 0.0

    half_pi = math.pi * 0.5
    inv_fi = math.pi / fi
    inv_fo = math.pi / fo
    fo_start = length - fo

    a_fund = 0.44 * amp
    a_h2 = 0.14 * amp
    a_h3 = 0.045 * amp

    cos = math.cos
    for k in range(length):
        if k < fi:
            env = 0.5 - 0.5 * cos(k * inv_fi)
        elif k >= fo_start:
            env = 0.5 + 0.5 * cos((k - fo_start) * inv_fo)
        else:
            env = 1.0

        breath = 1.0 + 0.06 * xl
        sample = ((y1 + y2) * a_fund + yh2 * a_h2 + yh3 * a_h3) * (env * breath)
        buf[i0 + k] += sample

        # Advance phasors
        nx1 = x1 * c1 - y1 * s1
        y1 = x1 * s1 + y1 * c1
        x1 = nx1

        nx2 = x2 * c2 - y2 * s2
        y2 = x2 * s2 + y2 * c2
        x2 = nx2

        nxh2 = xh2 * ch2 - yh2 * sh2
        yh2 = xh2 * sh2 + yh2 * ch2
        xh2 = nxh2

        nxh3 = xh3 * ch3 - yh3 * sh3
        yh3 = xh3 * sh3 + yh3 * ch3
        xh3 = nxh3

        nxl = xl * cl - yl * sl
        yl = xl * sl + yl * cl
        xl = nxl

        # Periodically keep unit-circle precision rock-solid
        if (k & 8191) == 8191:
            r1 = 1.0 / math.hypot(x1, y1)
            x1 *= r1
            y1 *= r1
            r2 = 1.0 / math.hypot(x2, y2)
            x2 *= r2
            y2 *= r2
            rh2 = 1.0 / math.hypot(xh2, yh2)
            xh2 *= rh2
            yh2 *= rh2
            rh3 = 1.0 / math.hypot(xh3, yh3)
            xh3 *= rh3
            yh3 *= rh3
            rl = 1.0 / math.hypot(xl, yl)
            xl *= rl
            yl *= rl
    _ = half_pi


def add_pluck(
    buf: array,
    t_start: float,
    freq: float,
    amp: float,
    decay: float = 0.28,
    brightness: float = 1.0,
) -> None:
    """Warm Rhodes/marimba arpeggio pluck: fundamental + soft 2nd/3rd harmonics + tine attack."""
    dur = min(1.35, decay * 5.2 + 0.04)
    n_total = len(buf)
    i0 = max(0, int(round(t_start * SR)))
    i1 = min(n_total, int(round((t_start + dur) * SR)))
    length = i1 - i0
    if length <= 0:
        return

    w1 = TWO_PI * freq / SR
    c1, s1 = math.cos(w1), math.sin(w1)
    x1, y1 = 1.0, 0.0

    w2 = TWO_PI * (freq * 2.0) / SR
    c2, s2 = math.cos(w2), math.sin(w2)
    x2, y2 = 1.0, 0.0

    w3 = TWO_PI * (freq * 3.0) / SR
    c3, s3 = math.cos(w3), math.sin(w3)
    x3, y3 = 1.0, 0.0

    w4 = TWO_PI * (freq * 4.0) / SR
    c4, s4 = math.cos(w4), math.sin(w4)
    x4, y4 = 1.0, 0.0

    d1 = math.exp(-1.0 / (decay * SR))
    d2 = math.exp(-1.0 / (max(0.03, decay * 0.48) * SR))
    d3 = math.exp(-1.0 / (max(0.018, decay * 0.22) * SR))
    d4 = math.exp(-1.0 / (0.014 * SR))

    e1 = 1.0
    e2 = 0.28 * brightness
    e3 = 0.10 * brightness
    e4 = 0.055 * brightness

    atk_n = max(1, int(0.0032 * SR))
    inv_atk = math.pi / atk_n
    rel_n = max(1, int(0.025 * SR))
    rel_start = max(atk_n, length - rel_n)
    inv_rel = math.pi / rel_n
    cos = math.cos

    for k in range(length):
        if k < atk_n:
            g = 0.5 - 0.5 * cos(k * inv_atk)
        elif k >= rel_start:
            g = 0.5 + 0.5 * cos((k - rel_start) * inv_rel)
        else:
            g = 1.0

        s = (y1 * e1 + y2 * e2 + y3 * e3 + y4 * e4) * (amp * g)
        buf[i0 + k] += s

        e1 *= d1
        e2 *= d2
        e3 *= d3
        e4 *= d4

        nx1 = x1 * c1 - y1 * s1
        y1 = x1 * s1 + y1 * c1
        x1 = nx1

        nx2 = x2 * c2 - y2 * s2
        y2 = x2 * s2 + y2 * c2
        x2 = nx2

        nx3 = x3 * c3 - y3 * s3
        y3 = x3 * s3 + y3 * c3
        x3 = nx3

        nx4 = x4 * c4 - y4 * s4
        y4 = x4 * s4 + y4 * c4
        x4 = nx4


def add_bass_note(
    buf: array,
    t_start: float,
    dur: float,
    freq: float,
    amp: float,
    attack: float = 0.014,
    release: float = 0.06,
    warmth: float = 0.22,
) -> None:
    """Clean, warm round bass (fundamental sine + soft 2nd & subtle 3rd harmonic)."""
    n_total = len(buf)
    i0 = max(0, int(round(t_start * SR)))
    i1 = min(n_total, int(round((t_start + dur) * SR)))
    length = i1 - i0
    if length <= 0:
        return

    w1 = TWO_PI * freq / SR
    c1, s1 = math.cos(w1), math.sin(w1)
    x1, y1 = 1.0, 0.0

    w2 = TWO_PI * (freq * 2.0) / SR
    c2, s2 = math.cos(w2), math.sin(w2)
    x2, y2 = 1.0, 0.0

    w3 = TWO_PI * (freq * 3.0) / SR
    c3, s3 = math.cos(w3), math.sin(w3)
    x3, y3 = 1.0, 0.0

    atk_n = max(1, int(attack * SR))
    rel_n = max(1, int(release * SR))
    if atk_n + rel_n > length:
        sc = length / float(atk_n + rel_n)
        atk_n = max(1, int(atk_n * sc))
        rel_n = max(1, int(rel_n * sc))
    rel_start = length - rel_n
    inv_atk = math.pi / atk_n
    inv_rel = math.pi / rel_n
    decay_mul = math.exp(-1.0 / (max(0.35, dur * 1.45) * SR))
    h2_mul = math.exp(-1.0 / (max(0.18, dur * 0.7) * SR))
    env_d = 1.0
    e2 = warmth
    e3 = warmth * 0.22
    cos = math.cos

    for k in range(length):
        if k < atk_n:
            g = 0.5 - 0.5 * cos(k * inv_atk)
        elif k >= rel_start:
            g = 0.5 + 0.5 * cos((k - rel_start) * inv_rel)
        else:
            g = 1.0

        buf[i0 + k] += (y1 + y2 * e2 + y3 * e3) * (amp * g * (0.45 + 0.55 * env_d))
        env_d *= decay_mul
        e2 *= h2_mul

        nx1 = x1 * c1 - y1 * s1
        y1 = x1 * s1 + y1 * c1
        x1 = nx1

        nx2 = x2 * c2 - y2 * s2
        y2 = x2 * s2 + y2 * c2
        x2 = nx2

        nx3 = x3 * c3 - y3 * s3
        y3 = x3 * s3 + y3 * c3
        x3 = nx3


def add_kick(buf: array, t_start: float, amp: float = 0.78) -> None:
    """Tight, warm muted kick (analytical pitch sweep 150 -> 46 Hz + soft felt transient)."""
    dur = 0.26
    n_total = len(buf)
    i0 = max(0, int(round(t_start * SR)))
    i1 = min(n_total, int(round((t_start + dur) * SR)))
    length = i1 - i0
    if length <= 0:
        return

    f_end = 46.0
    f_span = 104.0
    tau_pitch = 0.021
    tau_amp = 0.072
    atk_n = int(0.0028 * SR)
    inv_atk = math.pi / max(1, atk_n)
    rel_n = int(0.03 * SR)
    rel_start = max(atk_n, length - rel_n)
    inv_rel = math.pi / max(1, rel_n)

    sin = math.sin
    cos = math.cos
    exp = math.exp
    inv_sr = 1.0 / SR

    for k in range(length):
        t = k * inv_sr
        if k < atk_n:
            g = 0.5 - 0.5 * cos(k * inv_atk)
        elif k >= rel_start:
            g = 0.5 + 0.5 * cos((k - rel_start) * inv_rel)
        else:
            g = 1.0

        # Exact integral of f_end + f_span * exp(-t / tau_pitch)
        phase = TWO_PI * (f_end * t + f_span * tau_pitch * (1.0 - exp(-t / tau_pitch)))
        body = sin(phase) * exp(-t / tau_amp)
        # Soft muted felt beater warmth (no harsh click)
        beater = sin(TWO_PI * 210.0 * t) * exp(-t / 0.0055) * 0.16
        buf[i0 + k] += (body + beater) * (amp * g)


def add_hihat(
    buf: array,
    t_start: float,
    amp: float,
    decay: float,
    rng: random.Random,
) -> None:
    """Soft crisp hi-hat tick: band-limited bright filtered noise with silky envelope."""
    dur = min(0.10, decay * 4.5 + 0.01)
    n_total = len(buf)
    i0 = max(0, int(round(t_start * SR)))
    i1 = min(n_total, int(round((t_start + dur) * SR)))
    length = i1 - i0
    if length <= 0:
        return

    # 2-stage HPF + gentle LPF to isolate silky 5.5k-11k air tick
    hp1_prev_x = 0.0
    hp1_prev_y = 0.0
    hp2_prev_x = 0.0
    hp2_prev_y = 0.0
    lp_y = 0.0
    hp_a = 0.42
    lp_a = 0.55

    d = math.exp(-1.0 / (decay * SR))
    env = 1.0
    atk_n = max(1, int(0.0014 * SR))
    inv_atk = math.pi / atk_n
    cos = math.cos
    uniform = rng.uniform

    for k in range(length):
        x = uniform(-1.0, 1.0)
        y1 = hp_a * (hp1_prev_y + x - hp1_prev_x)
        hp1_prev_x, hp1_prev_y = x, y1
        y2 = hp_a * (hp2_prev_y + y1 - hp2_prev_x)
        hp2_prev_x, hp2_prev_y = y1, y2
        lp_y += lp_a * (y2 - lp_y)

        g = (0.5 - 0.5 * cos(k * inv_atk)) if k < atk_n else 1.0
        buf[i0 + k] += lp_y * (amp * env * g)
        env *= d


def add_soft_rim(buf: array, t_start: float, amp: float = 0.11) -> None:
    """Tasteful muted wooden rim click on backbeats."""
    dur = 0.045
    n_total = len(buf)
    i0 = max(0, int(round(t_start * SR)))
    i1 = min(n_total, int(round((t_start + dur) * SR)))
    length = i1 - i0
    if length <= 0:
        return

    inv_sr = 1.0 / SR
    sin = math.sin
    exp = math.exp
    cos = math.cos
    atk_n = max(1, int(0.0012 * SR))
    inv_atk = math.pi / atk_n
    for k in range(length):
        t = k * inv_sr
        g = (0.5 - 0.5 * cos(k * inv_atk)) if k < atk_n else 1.0
        s = (
            sin(TWO_PI * 1050.0 * t) * exp(-t / 0.0085) * 0.65
            + sin(TWO_PI * 1820.0 * t) * exp(-t / 0.0048) * 0.35
        )
        buf[i0 + k] += s * (amp * g)


def apply_svf_lpf_curve(buf: array, cutoff_fn, q_val: float = 0.72) -> None:
    """In-place 2-pole Chamberlin SVF low-pass filter with smoothly time-varying cutoff."""
    low = 0.0
    band = 0.0
    q = 1.0 / max(0.5, q_val)
    n = len(buf)
    block = 128
    sin = math.sin
    pi_over_sr = math.pi / SR

    for b0 in range(0, n, block):
        b1 = min(n, b0 + block)
        fc = clamp(cutoff_fn((b0 + b1) * 0.5 / SR), 80.0, 7200.0)
        f = 2.0 * sin(pi_over_sr * fc)
        for i in range(b0, b1):
            x = buf[i]
            low += f * band
            high = x - low - q * band
            band += f * high
            buf[i] = low


def apply_dotted_delay_and_space(buf: array, delay_s: float = 0.375, feedback: float = 0.27, wet: float = 0.30) -> None:
    """Lush damped dotted-eighth studio delay + subtle early reflections in-place."""
    n = len(buf)
    d_n = int(round(delay_s * SR))
    t1 = int(round(0.023 * SR))
    t2 = int(round(0.041 * SR))
    t3 = int(round(0.067 * SR))

    delay_line = make_buf(n)
    lp = 0.0
    lp_a = 0.26  # Warm ~2.1 kHz damping in feedback loop

    for i in range(n):
        x = buf[i]
        d_out = delay_line[i - d_n] if i >= d_n else 0.0
        lp += lp_a * (d_out - lp)
        delay_line[i] = x + lp * feedback

        er = 0.0
        if i >= t1:
            er += buf[i - t1] * 0.14
        if i >= t2:
            er += buf[i - t2] * 0.10
        if i >= t3:
            er += buf[i - t3] * 0.07

        buf[i] = x + lp * wet + er * 0.45


def apply_dc_block(buf: array, r: float = 0.9968) -> None:
    """Gentle ~24 Hz DC-blocking high-pass filter."""
    x_prev = 0.0
    y_prev = 0.0
    for i in range(len(buf)):
        x = buf[i]
        y = x - x_prev + r * y_prev
        x_prev = x
        y_prev = y
        buf[i] = y


def normalize_and_write_wav(path: Path, buf: array, target_peak: float = TARGET_PEAK) -> tuple[int, float, float]:
    """Normalize buffer cleanly to target_peak, apply TPDF dither, write 48kHz 16-bit mono WAV."""
    n = len(buf)
    # Guarantee exact silence on the very first & last 24 samples (zero edge clicks)
    edge = min(24, n // 8)
    for k in range(edge):
        g = k / float(edge)
        buf[k] *= g
        buf[n - 1 - k] *= g

    peak = 0.0
    for s in buf:
        a = abs(s)
        if a > peak:
            peak = a

    gain = (target_peak / peak) if peak > 1e-12 else 0.0

    # TPDF dither at +/-0.5 LSB for studio-clean fade tails
    rng = random.Random(424242)
    uniform = rng.uniform
    pcm = array("h", [0]) * n
    scale = 32767.0 * gain
    max_int = 0

    for i in range(n):
        if i < 4 or i >= n - 16:
            v = 0
        else:
            dither = uniform(-0.5, 0.5) + uniform(-0.5, 0.5)
            v = int(round(buf[i] * scale + dither))
            if v > 32767:
                v = 32767
            elif v < -32767:
                v = -32767
        pcm[i] = v
        av = abs(v)
        if av > max_int:
            max_int = av

    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        # Ensure little-endian 16-bit signed PCM
        wf.writeframes(struct.pack(f"<{n}h", *pcm))

    peak_norm = max_int / 32767.0
    peak_dbfs = 20.0 * math.log10(peak_norm) if peak_norm > 0 else -120.0
    return path.stat().st_size, peak_norm, peak_dbfs


# ---------------------------------------------------------------------------
# Soundtrack Composition (44.0 s @ 120 BPM, 7-scene cue map)
# ---------------------------------------------------------------------------

def build_soundtrack() -> array:
    rng = random.Random(20261202)
    pad_bus = make_buf(TOTAL_SAMPLES)
    bass_bus = make_buf(TOTAL_SAMPLES)
    arp_bus = make_buf(TOTAL_SAMPLES)
    perc_bus = make_buf(TOTAL_SAMPLES)
    fx_bus = make_buf(TOTAL_SAMPLES)

    # 1. Lush Pad Chord Progression (with overlapping crossfades across boundaries)
    # Format: (t_start, t_end, chord_notes, amp, fade_in, fade_out)
    chords = [
        # Scene 1 · Hook (0.0 - 6.0s): Deep atmospheric Fmaj9
        (0.0, 6.25, ["F2", "C3", "E3", "G3", "A3", "C4"], 0.27, 0.55, 0.45),

        # Scene 2 · Publish (6.0 - 12.0s): Uplifting Cmaj9 -> G6
        (5.90, 8.20, ["C3", "G3", "B3", "D4", "E4"], 0.25, 0.30, 0.35),
        (7.90, 10.20, ["G2", "D3", "G3", "B3", "E4", "A4"], 0.24, 0.30, 0.35),
        (9.90, 11.20, ["C3", "G3", "B3", "D4", "E4"], 0.24, 0.25, 0.30),
        (10.90, 12.25, ["G2", "D3", "B3", "E4", "G4"], 0.24, 0.25, 0.35),

        # Scene 3 · Diagrams (12.0 - 19.0s): Curious, tech-forward Am9 -> Fmaj7
        (11.90, 14.20, ["A2", "E3", "G3", "B3", "C4", "E4"], 0.25, 0.30, 0.35),
        (13.90, 16.20, ["F2", "C3", "E3", "A3", "C4"], 0.25, 0.30, 0.35),
        (15.90, 17.70, ["A2", "E3", "G3", "B3", "C4", "E4"], 0.26, 0.30, 0.35),
        (17.40, 19.25, ["F2", "C3", "E3", "A3", "C4", "E4"], 0.25, 0.30, 0.35),

        # Scene 4 · Charts & Themes (19.0 - 25.0s): Energetic Dm9 -> G13
        (18.90, 21.20, ["D3", "A3", "C4", "E4", "F4"], 0.24, 0.28, 0.35),
        (20.90, 23.20, ["G2", "F3", "A3", "B3", "E4"], 0.24, 0.28, 0.35),
        (22.90, 24.20, ["D3", "A3", "C4", "E4", "F4"], 0.24, 0.25, 0.30),
        (23.90, 25.25, ["G2", "F3", "A3", "B3", "E4"], 0.25, 0.25, 0.35),

        # Scene 5 · Feedback Loop (25.0 - 33.0s): Focused, airy Cmaj9 -> Em7 -> Fmaj7
        (24.90, 27.75, ["C3", "G3", "B3", "D4", "E4"], 0.24, 0.32, 0.40),
        (27.40, 30.25, ["E2", "B2", "D3", "G3", "B3", "D4"], 0.20, 0.35, 0.40),
        (29.90, 33.25, ["F2", "C3", "E3", "A3", "C4"], 0.25, 0.35, 0.40),

        # Scene 6 · Lint & Share (33.0 - 38.5s): Confident Am9 -> G6 building into finale
        (32.90, 35.20, ["A2", "E3", "G3", "B3", "C4", "E4"], 0.26, 0.30, 0.35),
        (34.90, 37.20, ["G2", "D3", "G3", "B3", "E4", "A4"], 0.27, 0.30, 0.35),
        (36.90, 38.75, ["G2", "D3", "A3", "B3", "D4", "E4"], 0.28, 0.25, 0.40),

        # Scene 7 · Finale (38.5 - 44.0s): Lush wide Cmaj9 resolution holding warm
        (38.42, 44.00, ["C2", "G2", "C3", "E3", "G3", "B3", "D4", "G4", "C5"], 0.31, 0.30, 2.05),
    ]

    for idx, (t0, t1, notes, amp, fi, fo) in enumerate(chords):
        per_voice = amp / math.sqrt(len(notes))
        for n_i, n_name in enumerate(notes):
            add_pad_voice(
                pad_bus,
                t0,
                t1,
                note_hz(n_name),
                per_voice,
                fade_in=fi,
                fade_out=fo,
                detune_cents=3.6 + 0.5 * (n_i % 3),
                phase_seed=idx * 1.7 + n_i * 0.93,
            )

    # Smooth scene-shaped low-pass filter automation on the pad bus
    def pad_cutoff(t: float) -> float:
        if t < 2.0:
            # Scene 1 intro: warm deep swell 360 -> 1250 Hz into the 2.0s drop
            return 360.0 + 890.0 * smoothstep(t / 2.0)
        if t < 6.0:
            return 1250.0 + 300.0 * smoothstep((t - 2.0) / 4.0)
        if t < 12.0:
            return 1550.0
        if t < 15.4:
            return 1450.0
        if t < 16.2:
            # Brighten smoothly into the 16.2s Light->Dark diagonal wipe!
            return 1450.0 + 1350.0 * smoothstep((t - 15.4) / 0.8)
        if t < 17.6:
            return 2800.0 - 1100.0 * smoothstep((t - 16.2) / 1.4)
        if t < 25.0:
            return 1750.0
        if t < 27.3:
            return 1550.0
        if t < 27.8:
            # Open calmer mid-range space for click + chime SFX (27.6 - 29.6s)
            return 1550.0 - 930.0 * smoothstep((t - 27.3) / 0.5)
        if t < 29.5:
            return 620.0
        if t < 30.3:
            return 620.0 + 1080.0 * smoothstep((t - 29.5) / 0.8)
        if t < 33.0:
            return 1700.0
        if t < 38.5:
            # Momentum build into finale
            return 1700.0 + 900.0 * smoothstep((t - 33.0) / 5.5)
        if t < 41.8:
            return 2500.0 - 700.0 * smoothstep((t - 38.5) / 3.3)
        # Warm gentle LPF close during the 42.0 - 44.0s fade-out
        return 1800.0 - 1200.0 * smoothstep((t - 41.8) / 2.2)

    apply_svf_lpf_curve(pad_bus, pad_cutoff, q_val=0.72)

    # 2. Warm Bass & Scene 1 Filtered Sub-Pulse
    # Scene 1 intro (0.0 - 2.0s): subtle filtered sub-pulse building tension into 2.0s
    for step in range(8):
        t = step * EIGHTH
        # Rising tension pulse on F2 + deep F1 warmth
        intensity = 0.35 + 0.65 * (step / 7.0)
        add_bass_note(bass_bus, t, 0.22, note_hz("F2"), 0.16 * intensity, attack=0.018, release=0.08, warmth=0.14)
        add_bass_note(bass_bus, t, 0.22, note_hz("F1"), 0.08 * intensity, attack=0.020, release=0.08, warmth=0.05)

    # Bass progression from beat drop at 2.0s through Finale
    bass_events = [
        # Scene 1 post-drop (2.0 - 6.0s)
        (2.0, 1.92, "F2", 0.32),
        (4.0, 1.42, "F2", 0.31),
        (5.5, 0.46, "G2", 0.25),

        # Scene 2 · Publish (6.0 - 12.0s): Cmaj9 -> G6
        (6.0, 0.92, "C2", 0.32), (7.0, 0.92, "C2", 0.28),
        (8.0, 0.92, "G2", 0.31), (9.0, 0.92, "G2", 0.28),
        (10.0, 0.92, "C2", 0.31), (11.0, 0.92, "G2", 0.30),

        # Scene 3 · Diagrams (12.0 - 19.0s): Am9 -> Fmaj7
        (12.0, 1.42, "A2", 0.30), (13.5, 0.45, "G2", 0.24),
        (14.0, 1.92, "F2", 0.31),
        (16.0, 1.42, "A2", 0.31),
        (17.5, 1.42, "F2", 0.30),

        # Scene 4 · Charts & Themes (19.0 - 25.0s): Energetic Dm9 -> G13
        (19.0, 0.70, "D2", 0.33), (19.75, 0.70, "D2", 0.28), (20.5, 0.45, "A2", 0.26),
        (21.0, 0.70, "G2", 0.33), (21.75, 0.70, "G2", 0.28), (22.5, 0.45, "B2", 0.25),
        (23.0, 0.92, "D2", 0.32),
        (24.0, 0.92, "G2", 0.33),

        # Scene 5 · Feedback Loop (25.0 - 33.0s): Cmaj9 -> Em7 -> Fmaj7 (calmer 27.6-29.6s)
        (25.0, 2.40, "C2", 0.29),
        (27.5, 2.40, "E2", 0.21),  # Softer during click/chime window
        (30.0, 1.45, "F2", 0.29), (31.5, 1.42, "F2", 0.27),

        # Scene 6 · Lint & Share (33.0 - 38.5s): Confident Am9 -> G6
        (33.0, 0.92, "A2", 0.32), (34.0, 0.92, "A2", 0.29),
        (35.0, 0.92, "G2", 0.32), (36.0, 0.92, "G2", 0.30),
        (37.0, 0.72, "G2", 0.31), (37.75, 0.70, "G2", 0.32),

        # Scene 7 · Finale (38.5 - 44.0s): Warm resolving C2 holding into fade
        (38.5, 5.20, "C2", 0.32),
    ]
    for t0, dur, n_name, amp in bass_events:
        add_bass_note(bass_bus, t0, dur, note_hz(n_name), amp, warmth=0.22)

    # 3. Crisp Rhodes / Marimba Arpeggio Plucks & Melodic Motifs
    def schedule_arp_pattern(
        t_start: float,
        t_end: float,
        step_dur: float,
        notes: list[str | None],
        base_amp: float,
        decay: float = 0.26,
        brightness: float = 1.0,
    ) -> None:
        t = t_start
        idx = 0
        while t < t_end - 1e-6:
            n_name = notes[idx % len(notes)]
            if n_name is not None:
                # Subtle musical accent on downbeats & natural velocity humanization
                accent = 1.08 if (idx % 4 == 0) else (0.96 if (idx % 2 == 0) else 0.86)
                jitter = 1.0 + rng.uniform(-0.04, 0.04)
                add_pluck(arp_bus, t, note_hz(n_name), base_amp * accent * jitter, decay=decay, brightness=brightness)
            t += step_dur
            idx += 1

    # Scene 1 post-drop (2.0 - 6.0s): Warm sparse hook motif on Fmaj9
    hook_notes = [
        (2.00, "A4", 0.20, 0.42), (2.50, "G4", 0.17, 0.36), (3.00, "E4", 0.18, 0.40), (3.75, "C5", 0.19, 0.45),
        (4.00, "A4", 0.21, 0.40), (4.50, "G4", 0.18, 0.34), (5.00, "C5", 0.20, 0.38), (5.50, "D5", 0.19, 0.34),
        (5.75, "E5", 0.18, 0.30),
    ]
    for t, n_name, amp, dec in hook_notes:
        add_pluck(arp_bus, t, note_hz(n_name), amp, decay=dec, brightness=0.95)

    # Scene 2 · Publish (6.0 - 12.0s): Crisp uplifting Cmaj9 / G6 arpeggio pluck
    schedule_arp_pattern(6.0, 8.0, EIGHTH, ["C4", "E4", "G4", "B4", "D5", "B4", "G4", "E4"], 0.20, decay=0.25, brightness=1.08)
    schedule_arp_pattern(8.0, 10.0, EIGHTH, ["G4", "B4", "D5", "E5", "G5", "E5", "D5", "B4"], 0.20, decay=0.25, brightness=1.10)
    schedule_arp_pattern(10.0, 11.0, EIGHTH, ["C4", "G4", "B4", "E5"], 0.20, decay=0.24, brightness=1.08)
    schedule_arp_pattern(11.0, 12.0, EIGHTH, ["D4", "G4", "B4", "E5"], 0.20, decay=0.24, brightness=1.08)

    # Scene 3 · Diagrams (12.0 - 19.0s): Curious, tech-forward Am9 -> Fmaj7
    schedule_arp_pattern(12.0, 14.0, EIGHTH, ["A4", "E5", "B4", "C5", "G4", "E5", "B4", None], 0.19, decay=0.27, brightness=1.05)
    schedule_arp_pattern(14.0, 16.0, EIGHTH, ["F4", "C5", "A4", "E5", "C5", "A4", "E4", "C5"], 0.19, decay=0.27, brightness=1.05)
    schedule_arp_pattern(16.0, 17.5, EIGHTH, ["A4", "B4", "E5", "G5", "E5", "C5"], 0.20, decay=0.29, brightness=1.18)
    schedule_arp_pattern(17.5, 19.0, EIGHTH, ["F4", "A4", "C5", "E5", "C5", "A4"], 0.19, decay=0.27, brightness=1.05)

    # Scene 4 · Charts & Themes (19.0 - 25.0s): Energetic Dm9 -> G13 rhythmic synth pluck
    schedule_arp_pattern(
        19.0, 21.0, SIXTEENTH,
        ["D4", None, "A4", "C5", None, "E5", "F5", None, "D5", None, "C5", "A4", "E5", None, "F5", "A5"],
        0.21, decay=0.19, brightness=1.25,
    )
    schedule_arp_pattern(
        21.0, 23.0, SIXTEENTH,
        ["G4", None, "B4", "E5", None, "F5", "E5", None, "D5", None, "B4", "A4", "E5", None, "D5", "B4"],
        0.21, decay=0.19, brightness=1.25,
    )
    schedule_arp_pattern(
        23.0, 24.0, SIXTEENTH,
        ["D4", None, "A4", "C5", "E5", None, "F5", "A5"],
        0.21, decay=0.20, brightness=1.25,
    )
    schedule_arp_pattern(
        24.0, 25.0, SIXTEENTH,
        ["G4", None, "B4", "D5", "E5", None, "G5", "B5"],
        0.21, decay=0.20, brightness=1.28,
    )

    # Scene 5 · Feedback Loop (25.0 - 33.0s): Focused, airy Cmaj9 -> Em7 -> Fmaj7
    # Calmer mid-range space 27.6 - 29.6s so click & approval chime SFX shine cleanly!
    schedule_arp_pattern(25.0, 27.5, EIGHTH, ["C5", None, "G4", "D5", "E5", None, "B4", "G4", "C5", None], 0.17, decay=0.34, brightness=0.92)
    # Sparse soft low-mid anchor notes only during 27.5 - 29.75s (leaving 900-2000Hz wide open!)
    add_pluck(arp_bus, 27.50, note_hz("E4"), 0.11, decay=0.36, brightness=0.65)
    add_pluck(arp_bus, 28.75, note_hz("G4"), 0.09, decay=0.32, brightness=0.60)
    # Warm re-entry after the approval chime
    schedule_arp_pattern(30.0, 33.0, EIGHTH, ["F4", "C5", "E5", "A4", "C5", None, "E5", "G5", "F5", "E5", "C5", "A4"], 0.18, decay=0.30, brightness=1.00)

    # Scene 6 · Lint & Share (33.0 - 38.5s): Confident Am9 -> G6 ascending momentum
    schedule_arp_pattern(33.0, 35.0, EIGHTH, ["A4", "C5", "E5", "G5", "B5", "G5", "E5", "C5"], 0.20, decay=0.25, brightness=1.14)
    schedule_arp_pattern(35.0, 37.0, EIGHTH, ["G4", "B4", "D5", "E5", "A5", "G5", "E5", "D5"], 0.21, decay=0.25, brightness=1.18)
    # Ascending lift into 38.5s finale
    lift_notes = ["G4", "A4", "B4", "D5", "E5", "G5"]
    for idx, n_name in enumerate(lift_notes):
        add_pluck(arp_bus, 37.0 + idx * EIGHTH, note_hz(n_name), 0.19 + idx * 0.008, decay=0.28, brightness=1.22)

    # Scene 7 · Finale (38.5 - 44.0s): Warm cascading Cmaj9 bloom ringing out gracefully
    finale_cascade = [
        (38.50, "C5", 0.22, 0.95),
        (38.75, "E5", 0.20, 0.90),
        (39.00, "G5", 0.19, 0.90),
        (39.25, "B5", 0.17, 0.95),
        (39.50, "D6", 0.15, 1.05),
        (40.00, "C6", 0.14, 1.25),
    ]
    for t, n_name, amp, dec in finale_cascade:
        add_pluck(arp_bus, t, note_hz(n_name), amp, decay=dec, brightness=0.95)

    # Add studio dotted-eighth delay + subtle early reflections to arpeggio bus
    apply_dotted_delay_and_space(arp_bus, delay_s=0.375, feedback=0.26, wet=0.28)

    # 4. Percussion: Tight Muted Kick + Soft Eighth-Note Hi-Hat Ticks + Subtle Rim
    kick_times: list[float] = []

    def add_bar_groove(
        t_bar: float,
        duration: float,
        kick_offsets: list[float],
        hat_amp: float,
        rim_offsets: list[float],
        kick_amp: float = 0.64,
    ) -> None:
        for ko in kick_offsets:
            if ko < duration - 1e-6:
                tk = t_bar + ko
                add_kick(perc_bus, tk, amp=kick_amp)
                kick_times.append(tk)
        for ro in rim_offsets:
            if ro < duration - 1e-6:
                add_soft_rim(perc_bus, t_bar + ro, amp=0.095)
        n_eighths = int(round(duration / EIGHTH))
        for e in range(n_eighths):
            th = t_bar + e * EIGHTH
            if hat_amp > 0.0:
                is_onbeat = (e % 2 == 0)
                a = hat_amp * (1.0 if is_onbeat else 0.68) * (1.0 + rng.uniform(-0.06, 0.06))
                dec = 0.022 if is_onbeat else 0.015
                add_hihat(perc_bus, th, a, dec, rng)

    # Scene 1 post-drop (2.0 - 6.0s): Beat drop at 2.0s!
    add_bar_groove(2.0, 2.0, [0.0, 1.0], hat_amp=0.09, rim_offsets=[], kick_amp=0.60)
    add_bar_groove(4.0, 2.0, [0.0, 1.0, 1.75], hat_amp=0.11, rim_offsets=[0.5, 1.5], kick_amp=0.62)

    # Scene 2 · Publish (6.0 - 12.0s): Tight muted kick + crisp 8th hi-hat ticks
    add_bar_groove(6.0, 2.0, [0.0, 1.0], hat_amp=0.13, rim_offsets=[0.5, 1.5], kick_amp=0.66)
    add_bar_groove(8.0, 2.0, [0.0, 0.75, 1.0], hat_amp=0.13, rim_offsets=[0.5, 1.5], kick_amp=0.66)
    add_bar_groove(10.0, 2.0, [0.0, 1.0, 1.75], hat_amp=0.13, rim_offsets=[0.5, 1.5], kick_amp=0.66)

    # Scene 3 · Diagrams (12.0 - 19.0s): Tech-forward steady groove
    add_bar_groove(12.0, 2.0, [0.0, 1.0], hat_amp=0.12, rim_offsets=[0.5, 1.5], kick_amp=0.62)
    add_bar_groove(14.0, 2.0, [0.0, 1.0], hat_amp=0.12, rim_offsets=[0.5, 1.5], kick_amp=0.62)
    add_bar_groove(16.0, 2.0, [0.0, 1.0], hat_amp=0.13, rim_offsets=[0.5, 1.5], kick_amp=0.63)
    add_bar_groove(18.0, 1.0, [0.0, 0.75], hat_amp=0.13, rim_offsets=[0.5], kick_amp=0.63)

    # Scene 4 · Charts & Themes (19.0 - 25.0s): Energetic groove
    add_bar_groove(19.0, 2.0, [0.0, 0.75, 1.0, 1.75], hat_amp=0.15, rim_offsets=[0.5, 1.5], kick_amp=0.70)
    add_bar_groove(21.0, 2.0, [0.0, 0.75, 1.0, 1.75], hat_amp=0.15, rim_offsets=[0.5, 1.5], kick_amp=0.70)
    add_bar_groove(23.0, 2.0, [0.0, 0.75, 1.0, 1.5], hat_amp=0.15, rim_offsets=[0.5, 1.5], kick_amp=0.70)

    # Scene 5 · Feedback Loop (25.0 - 33.0s): Airy & calmer during 27.6 - 29.6s
    add_bar_groove(25.0, 2.5, [0.0, 1.0, 2.0], hat_amp=0.10, rim_offsets=[0.5, 1.5], kick_amp=0.56)
    # 27.5 - 30.0s: super gentle pulse so UI click & approval chime pop cleanly
    add_bar_groove(27.5, 2.5, [0.0], hat_amp=0.045, rim_offsets=[], kick_amp=0.38)
    add_bar_groove(30.0, 3.0, [0.0, 1.0, 2.0, 2.75], hat_amp=0.11, rim_offsets=[0.5, 1.5, 2.5], kick_amp=0.60)

    # Scene 6 · Lint & Share (33.0 - 38.5s): Confident momentum building into finale
    add_bar_groove(33.0, 2.0, [0.0, 1.0, 1.75], hat_amp=0.14, rim_offsets=[0.5, 1.5], kick_amp=0.68)
    add_bar_groove(35.0, 2.0, [0.0, 0.75, 1.0, 1.75], hat_amp=0.15, rim_offsets=[0.5, 1.5], kick_amp=0.69)
    add_bar_groove(37.0, 1.5, [0.0, 0.5, 1.0], hat_amp=0.16, rim_offsets=[0.5, 1.0], kick_amp=0.70)

    # Scene 7 · Finale (38.5 - 44.0s): Single warm resolving downbeat kick, then percussion rests
    add_kick(perc_bus, 38.5, amp=0.62)
    kick_times.append(38.5)

    # 5. Special FX Cues
    # 5a. Subtle airy tension riser leading into the 2.0s beat drop
    riser_n = int(round(1.90 * SR))
    low_r = 0.0
    band_r = 0.0
    for k in range(riser_n):
        u = k / float(riser_n)
        fc = 260.0 + 1900.0 * (u * u)
        f = 2.0 * math.sin(math.pi * fc / SR)
        x = rng.uniform(-1.0, 1.0)
        low_r += f * band_r
        high_r = x - low_r - 0.85 * band_r
        band_r += f * high_r
        # Smooth rise then rapid drop right before 2.0s
        env = (u * u) * (1.0 if u < 0.94 else (1.0 - (u - 0.94) / 0.06))
        fx_bus[int(0.10 * SR) + k] += band_r * (0.095 * env)

    # 5b. Bright crystalline shimmer swell peaking at 16.2s (Light -> Dark diagonal wipe!)
    shim_start = 15.35
    shim_peak = 16.20
    shim_end = 17.40
    shim_notes = ["E5", "G5", "B5", "D6", "E6"]
    for idx, n_name in enumerate(shim_notes):
        add_pad_voice(
            fx_bus,
            shim_start + idx * 0.05,
            shim_end,
            note_hz(n_name),
            0.058,
            fade_in=max(0.35, shim_peak - (shim_start + idx * 0.05)),
            fade_out=shim_end - shim_peak,
            detune_cents=5.0,
            phase_seed=idx * 2.1,
        )
    # Silky airy shimmer wash peaking right at 16.2s
    w0 = int(round(15.55 * SR))
    w1 = int(round(16.95 * SR))
    w_len = w1 - w0
    low_s = 0.0
    band_s = 0.0
    for k in range(w_len):
        t = (w0 + k) / SR
        if t < shim_peak:
            u = (t - 15.55) / (shim_peak - 15.55)
            env = smoothstep(u)
            fc = 900.0 + 2600.0 * u
        else:
            u = (t - shim_peak) / (16.95 - shim_peak)
            env = 1.0 - smoothstep(u)
            fc = 3500.0 - 2100.0 * u
        f = 2.0 * math.sin(math.pi * fc / SR)
        x = rng.uniform(-1.0, 1.0)
        low_s += f * band_s
        high_s = x - low_s - 0.72 * band_s
        band_s += f * high_s
        fx_bus[w0 + k] += band_s * (0.085 * env)

    # 6. Subtle Sidechain Ducking Envelope from Kick Hits (gives clean studio glue)
    duck = array("d", [1.0]) * TOTAL_SAMPLES
    atk_d = int(0.007 * SR)
    rel_d = int(0.145 * SR)
    depth = 0.22  # ~-2.1 dB gentle studio pump on pad & bass
    for tk in kick_times:
        i0 = int(round(tk * SR))
        for k in range(atk_d):
            pos = i0 + k
            if pos < TOTAL_SAMPLES:
                g = 1.0 - depth * (k / float(atk_d))
                if g < duck[pos]:
                    duck[pos] = g
        for k in range(rel_d):
            pos = i0 + atk_d + k
            if pos < TOTAL_SAMPLES:
                u = k / float(rel_d)
                g = (1.0 - depth) + depth * smoothstep(u)
                if g < duck[pos]:
                    duck[pos] = g

    # 7. Master Mixdown + Scene 5 Space Automation + 42.0-44.0s Graceful Fade-out
    master = make_buf(TOTAL_SAMPLES)
    tanh = math.tanh
    fade_start_i = int(round(42.0 * SR))
    fade_len = TOTAL_SAMPLES - fade_start_i
    cos = math.cos
    inv_fade = math.pi / max(1, fade_len)

    # Precompute Scene 5 calmer mid-range window (27.4 - 29.8s)
    s5_in0, s5_in1 = int(27.35 * SR), int(27.75 * SR)
    s5_out0, s5_out1 = int(29.45 * SR), int(29.95 * SR)

    for i in range(TOTAL_SAMPLES):
        # Smooth calm dip on pad during Scene 5 click/chime window
        if s5_in0 <= i < s5_in1:
            u = (i - s5_in0) / float(s5_in1 - s5_in0)
            s5_pad_g = 1.0 - 0.28 * smoothstep(u)
        elif s5_in1 <= i < s5_out0:
            s5_pad_g = 0.72
        elif s5_out0 <= i < s5_out1:
            u = (i - s5_out0) / float(s5_out1 - s5_out0)
            s5_pad_g = 0.72 + 0.28 * smoothstep(u)
        else:
            s5_pad_g = 1.0

        d_g = duck[i]
        mix = (
            pad_bus[i] * (0.95 * d_g * s5_pad_g)
            + bass_bus[i] * (0.92 * (0.5 + 0.5 * d_g))
            + arp_bus[i] * 0.90
            + perc_bus[i] * 0.95
            + fx_bus[i] * 0.92
        )

        # Gentle studio tape warmth (very subtle soft saturation)
        mix = tanh(mix * 1.12) / 1.12

        # Guaranteed smooth cosine fade-out over the last 2.0s (42.0 - 44.0s)
        if i >= fade_start_i:
            mix *= 0.5 + 0.5 * cos((i - fade_start_i) * inv_fade)

        master[i] = mix

    apply_dc_block(master)
    return master


# ---------------------------------------------------------------------------
# 4 Tactile UI Sound Effects
# ---------------------------------------------------------------------------

def build_click_sfx() -> array:
    """click.wav (0.09 s): Crisp, subtle modern UI mouse click."""
    n = int(round(0.09 * SR))
    buf = make_buf(n)
    rng = random.Random(101)
    inv_sr = 1.0 / SR
    sin = math.sin
    cos = math.cos
    exp = math.exp

    # Tiny band-passed air transient
    lp = 0.0
    hp_x = 0.0
    hp_y = 0.0
    atk_n = max(1, int(0.00045 * SR))
    inv_atk = math.pi / atk_n
    rel_n = int(0.014 * SR)
    rel_start = n - rel_n
    inv_rel = math.pi / rel_n

    for k in range(n):
        t = k * inv_sr
        g = (0.5 - 0.5 * cos(k * inv_atk)) if k < atk_n else (
            (0.5 + 0.5 * cos((k - rel_start) * inv_rel)) if k >= rel_start else 1.0
        )

        # Short high-frequency damped transient (3300 -> 1750 Hz in ~2.8 ms)
        ph_hi = TWO_PI * (1750.0 * t + 1550.0 * 0.0028 * (1.0 - exp(-t / 0.0028)))
        hi_tick = sin(ph_hi) * exp(-t / 0.0032) * 0.52

        # Warm 900 Hz tactile body (960 -> 820 Hz)
        ph_body = TWO_PI * (820.0 * t + 140.0 * 0.007 * (1.0 - exp(-t / 0.007)))
        body = sin(ph_body) * exp(-t / 0.0115) * 0.62

        # Subtle crisp air micro-burst
        nx = rng.uniform(-1.0, 1.0)
        hy = 0.55 * (hp_y + nx - hp_x)
        hp_x, hp_y = nx, hy
        lp += 0.45 * (hy - lp)
        air = lp * exp(-t / 0.0022) * 0.24

        buf[k] = (hi_tick + body + air) * g

    apply_dc_block(buf)
    return buf


def build_pop_sfx() -> array:
    """pop.wav (0.14 s): Soft spring-pop for card/node entrances (320 Hz -> 640 Hz)."""
    n = int(round(0.14 * SR))
    buf = make_buf(n)
    inv_sr = 1.0 / SR
    sin = math.sin
    cos = math.cos
    exp = math.exp

    atk_n = max(1, int(0.0032 * SR))
    inv_atk = math.pi / atk_n
    rel_n = int(0.022 * SR)
    rel_start = n - rel_n
    inv_rel = math.pi / rel_n

    # Smooth exponential pitch glide 320 Hz -> 640 Hz (tau = 0.024 s)
    # f(t) = 640 - 320 * exp(-t / tau)
    # Integral: 640*t - 320*tau*(1 - exp(-t/tau))
    tau_f = 0.024
    for k in range(n):
        t = k * inv_sr
        if k < atk_n:
            g = 0.5 - 0.5 * cos(k * inv_atk)
        elif k >= rel_start:
            g = 0.5 + 0.5 * cos((k - rel_start) * inv_rel)
        else:
            g = 1.0

        phase = TWO_PI * (640.0 * t - 320.0 * tau_f * (1.0 - exp(-t / tau_f)))
        env = exp(-t / 0.032)
        tone = sin(phase) * env + sin(phase * 2.0) * (0.14 * exp(-t / 0.017))
        # Subtle warm tactile spring impulse at onset
        thump = sin(TWO_PI * 240.0 * t) * exp(-t / 0.0065) * 0.16
        buf[k] = (tone + thump) * g

    apply_dc_block(buf)
    return buf


def build_whoosh_sfx() -> array:
    """whoosh.wav (0.38 s): Airy, smooth 2-pole SVF filtered noise transition sweep."""
    n = int(round(0.38 * SR))
    buf = make_buf(n)
    rng = random.Random(303)

    # 2-pole Chamberlin SVF bandpass + lowpass blend
    low = 0.0
    band = 0.0
    lp_smooth = 0.0
    q = 1.0 / 1.35  # Gentle airy resonance
    sin = math.sin
    pi = math.pi

    for k in range(n):
        u = k / float(n - 1)
        # Asymmetric smooth swell peaking around u = 0.40 (0.15s)
        if u < 0.40:
            e = smoothstep(u / 0.40)
            fc = 260.0 + 2250.0 * (e ** 1.15)
        else:
            e = 1.0 - smoothstep((u - 0.40) / 0.60)
            fc = 520.0 + 1990.0 * (e ** 1.25)

        f = 2.0 * sin(pi * fc / SR)
        # Soft pink-ish tilt noise (average of 2 uniforms reduces high-freq harshness)
        x = (rng.uniform(-1.0, 1.0) + rng.uniform(-1.0, 1.0)) * 0.5
        low += f * band
        high = x - low - q * band
        band += f * high

        # Blend airy bandpass with warm lowpass body, then smooth high-freq edge
        raw = band * 0.72 + low * 0.28
        lp_smooth += 0.48 * (raw - lp_smooth)

        # Clean raised-cosine fade envelope guaranteed 0 at both endpoints
        env = math.sin(pi * u) ** 1.35
        buf[k] = lp_smooth * env

    apply_dc_block(buf)
    return buf


def build_chime_sfx() -> array:
    """chime.wav (0.65 s): Warm two-note ascending approval chime (C6 -> G6 Rhodes bell)."""
    n = int(round(0.65 * SR))
    buf = make_buf(n)

    def render_bell_note(t_start: float, freq: float, amp: float, decay: float) -> None:
        i0 = int(round(t_start * SR))
        length = n - i0
        if length <= 0:
            return
        inv_sr = 1.0 / SR
        sin = math.sin
        cos = math.cos
        exp = math.exp
        atk_n = max(1, int(0.004 * SR))
        inv_atk = math.pi / atk_n
        rel_n = int(0.045 * SR)
        rel_start = max(atk_n, length - rel_n)
        inv_rel = math.pi / max(1, rel_n)

        for k in range(length):
            t = k * inv_sr
            if k < atk_n:
                g = 0.5 - 0.5 * cos(k * inv_atk)
            elif k >= rel_start:
                g = 0.5 + 0.5 * cos((k - rel_start) * inv_rel)
            else:
                g = 1.0

            # Warm Rhodes bell harmonics + subtle lower octave body so C6/G6 feels warm & lush
            s = (
                sin(TWO_PI * (freq * 0.5) * t) * exp(-t / (decay * 0.75)) * 0.11
                + sin(TWO_PI * freq * t) * exp(-t / decay) * 0.78
                + sin(TWO_PI * (freq * 2.0) * t) * exp(-t / (decay * 0.42)) * 0.19
                + sin(TWO_PI * (freq * 3.0) * t) * exp(-t / (decay * 0.20)) * 0.06
                + sin(TWO_PI * (freq * 5.0) * t) * exp(-t / 0.030) * 0.022
            )
            buf[i0 + k] += s * (amp * g)

    # Note 1: C6 (1046.50 Hz), Note 2: G6 (1567.98 Hz) entering 115 ms later
    render_bell_note(0.000, note_hz("C6"), amp=0.68, decay=0.20)
    render_bell_note(0.115, note_hz("G6"), amp=0.76, decay=0.22)

    apply_dc_block(buf)
    return buf


def main() -> None:
    project_root = Path(__file__).resolve().parent.parent
    media_dir = project_root / "media"
    media_dir.mkdir(parents=True, exist_ok=True)

    outputs = [
        ("soundtrack.wav", build_soundtrack()),
        ("click.wav", build_click_sfx()),
        ("pop.wav", build_pop_sfx()),
        ("whoosh.wav", build_whoosh_sfx()),
        ("chime.wav", build_chime_sfx()),
    ]

    print(f"Generated {len(outputs)} WAV files in {media_dir}:")
    for fname, buf in outputs:
        out_path = media_dir / fname
        size_bytes, peak_norm, peak_dbfs = normalize_and_write_wav(out_path, buf)
        dur = len(buf) / float(SR)
        print(
            f"  {fname:16s}  dur={dur:5.2f}s  size={size_bytes:9d} B  "
            f"peak={peak_norm:.4f} ({peak_dbfs:+.2f} dBFS)"
        )


if __name__ == "__main__":
    main()
