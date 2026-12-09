"""Build the six-second GAEA launch soundtrack.

Beat map is measured from the delivered cut (frontend/public/boot/gaea-boot-scene.mp4,
145 frames @ 24 fps, luma sweep 2026-12-08): first light 0.63 s, dawn rise to 3.4 s,
bloom peaks 4.29 s, white falls into the valley reveal at 5.04 s, picture ends
6.041667 s. The approved voice line is baked in at 2.0 s and runs to the end.
"""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 48_000
DURATION = 6.041667
COUNT = 290_000
ROOT = Path(__file__).resolve().parents[2]
VOICE = ROOT / "design" / "boot-sonic" / "voice-selected.wav"
OUTPUT = ROOT / "frontend" / "public" / "boot-gaea-launch-6s.wav"
RNG = np.random.default_rng(20261208)

# Measured picture beats (seconds).
FIRST_LIGHT = 0.63
BLOOM_PEAK = 4.29
VALLEY_LAND = 4.95
VOICE_AT = 2.0


def sample_count(duration: float) -> int:
    return max(1, int(round(duration * SR)))


def smooth_envelope(count: int, attack: float, release: float) -> np.ndarray:
    t = np.arange(count, dtype=np.float64) / SR
    attack_samples = max(1, sample_count(attack))
    release_samples = max(1, sample_count(release))
    attack_env = np.sin(np.minimum(1.0, np.arange(count) / attack_samples) * math.pi / 2) ** 2
    release_env = np.sin(
        np.minimum(1.0, np.arange(count)[::-1] / release_samples) * math.pi / 2
    ) ** 2
    return attack_env * release_env


def pad(
    frequency: float,
    duration: float,
    *,
    gain: float,
    attack: float = 0.5,
    release: float = 1.0,
    phase: float = 0.0,
) -> np.ndarray:
    count = sample_count(duration)
    t = np.arange(count, dtype=np.float64) / SR
    lfo = 0.94 + 0.06 * np.sin(2 * math.pi * 0.19 * t + 0.8)
    wave = (
        np.sin(2 * math.pi * frequency * t + phase)
        + 0.22 * np.sin(2 * math.pi * frequency * 2.002 * t + phase * 0.31)
        + 0.07 * np.sin(2 * math.pi * frequency * 3.997 * t + phase * 0.63)
    )
    return wave * smooth_envelope(count, attack, release) * lfo * gain


def glass(frequency: float, duration: float, gain: float) -> np.ndarray:
    count = sample_count(duration)
    t = np.arange(count, dtype=np.float64) / SR
    env = (1.0 - np.exp(-t / 0.006)) * np.exp(-t / 0.24)
    return (
        np.sin(2 * math.pi * frequency * t)
        + 0.31 * np.sin(2 * math.pi * frequency * 2.41 * t)
        + 0.10 * np.sin(2 * math.pi * frequency * 3.93 * t)
    ) * env * gain


def low_pulse(frequency: float, duration: float, gain: float) -> np.ndarray:
    count = sample_count(duration)
    t = np.arange(count, dtype=np.float64) / SR
    env = (1.0 - np.exp(-t / 0.008)) * np.exp(-t / max(0.08, duration * 0.42))
    return np.sin(2 * math.pi * frequency * t) * env * gain


def filtered_noise(
    duration: float,
    low: float,
    high: float,
    *,
    gain: float,
    attack: float,
    release: float,
    rise: float = 0.0,
) -> np.ndarray:
    count = sample_count(duration)
    noise = RNG.standard_normal(count)
    sos = signal.butter(3, [low, high], btype="bandpass", fs=SR, output="sos")
    noise = signal.sosfilt(sos, noise)
    noise /= max(np.max(np.abs(noise)), 1e-8)
    env = smooth_envelope(count, attack, release)
    if rise > 0:
        env *= np.linspace(0.0, 1.0, count) ** rise
    return noise * env * gain


def sweep(
    start_hz: float,
    end_hz: float,
    duration: float,
    *,
    gain: float,
    attack: float,
    release: float,
) -> np.ndarray:
    count = sample_count(duration)
    t = np.arange(count, dtype=np.float64) / SR
    phase = 2 * math.pi * (
        start_hz * t + 0.5 * ((end_hz - start_hz) / max(duration, 1e-6)) * t * t
    )
    return np.sin(phase) * smooth_envelope(count, attack, release) * gain


def place(
    target: np.ndarray,
    source: np.ndarray,
    at: float,
    *,
    left_gain: float = 1.0,
    right_gain: float = 1.0,
) -> None:
    start = sample_count(at)
    end = min(len(target), start + len(source))
    if end <= start:
        return
    frame = source[: end - start]
    if frame.ndim == 1:
        target[start:end, 0] += frame * left_gain
        target[start:end, 1] += frame * right_gain
        return
    target[start:end, 0] += frame[:, 0] * left_gain
    target[start:end, 1] += frame[:, 1] * right_gain


def read_voice() -> np.ndarray:
    sample_rate, samples = wavfile.read(VOICE)
    if sample_rate != SR:
        raise ValueError(f"Voice must be {SR} Hz, got {sample_rate}")
    audio = samples.astype(np.float64)
    if np.max(np.abs(audio)) > 1.5:
        audio /= 32768.0
    if audio.ndim == 1:
        audio = np.column_stack((audio, audio))
    return audio


def main() -> None:
    mix = np.zeros((COUNT, 2), dtype=np.float64)

    # Deep ignition in G: a grounded sub floor for the dark opening frames.
    place(mix, pad(49.0, 6.0, gain=0.070, attack=0.50, release=1.10), 0.0)
    place(mix, pad(73.42, 5.7, gain=0.028, attack=0.90, release=1.10), 0.15, right_gain=0.94)

    # Dawn: the chord grows interval by interval as the horizon brightens.
    place(mix, pad(98.0, 5.4, gain=0.022, attack=1.6, release=1.2), 0.55)
    place(mix, pad(146.83, 4.5, gain=0.014, attack=1.5, release=1.2), 1.50, right_gain=0.95)
    place(mix, pad(196.0, 3.5, gain=0.011, attack=1.3, release=1.1), 2.40)
    place(mix, pad(246.94, 2.6, gain=0.009, attack=0.8, release=1.6), 3.20, right_gain=0.92)

    # First light at 0.63 s and star ticks as the field settles.
    place(mix, glass(783.99, 1.45, 0.024), FIRST_LIGHT, left_gain=1.0, right_gain=0.86)
    place(mix, glass(1174.66, 1.35, 0.014), 1.35, left_gain=0.76, right_gain=1.0)
    place(mix, glass(1567.98, 1.10, 0.008), 1.95, left_gain=0.88, right_gain=1.0)

    # Stereo air keeps the star field alive under everything else.
    place(
        mix,
        filtered_noise(5.75, 650, 5600, gain=0.008, attack=1.0, release=1.3),
        0.15,
        left_gain=0.92,
        right_gain=1.0,
    )

    # The approved voice begins at 2.0 s, clear and centered over the bed.
    voice = read_voice()
    place(mix, voice, VOICE_AT, left_gain=0.91, right_gain=0.91)

    # Riser lands exactly on the bloom peak at 4.29 s.
    riser = BLOOM_PEAK - 3.38
    place(
        mix,
        filtered_noise(riser, 350, 9000, gain=0.030, attack=0.85, release=0.06, rise=2.0),
        3.38,
        left_gain=0.90,
        right_gain=1.0,
    )
    place(
        mix,
        sweep(150.0, 1180.0, riser - 0.03, gain=0.022, attack=0.80, release=0.08),
        3.40,
        left_gain=0.94,
        right_gain=1.0,
    )

    # Light-through-white: the flash breathes at the peak, glass blooms just after.
    place(
        mix,
        filtered_noise(0.60, 1200, 12500, gain=0.050, attack=0.015, release=0.50),
        BLOOM_PEAK - 0.05,
        left_gain=0.88,
        right_gain=1.0,
    )
    place(mix, glass(1046.50, 0.90, 0.024), BLOOM_PEAK - 0.02, left_gain=1.0, right_gain=0.72)
    place(mix, glass(1318.51, 0.80, 0.016), BLOOM_PEAK + 0.02, left_gain=0.68, right_gain=1.0)

    # White plateau: bright air hangs while the picture holds.
    place(
        mix,
        filtered_noise(0.75, 2500, 9000, gain=0.012, attack=0.15, release=0.60),
        BLOOM_PEAK + 0.03,
        left_gain=0.95,
        right_gain=1.0,
    )
    place(mix, glass(1567.98, 0.70, 0.010), BLOOM_PEAK + 0.13, left_gain=0.55, right_gain=1.0)

    # Valley arrival at 4.95 s: one grounded pulse, then a warm settling chord.
    place(mix, low_pulse(49.0, 1.10, 0.055), VALLEY_LAND - 0.01, right_gain=0.96)
    place(mix, low_pulse(98.0, 0.80, 0.020), VALLEY_LAND + 0.01, right_gain=0.96)
    place(mix, pad(196.0, 1.05, gain=0.012, attack=0.08, release=0.82), 5.00)
    place(mix, pad(293.66, 1.02, gain=0.009, attack=0.12, release=0.82), 5.03)
    place(mix, pad(392.0, 0.96, gain=0.006, attack=0.16, release=0.78), 5.06)

    # Tame peaks and finish exactly at the picture's frame boundary.
    mix = np.tanh(mix * 1.04) / 1.04
    fade_in = np.minimum(1.0, np.arange(COUNT) / sample_count(0.025))
    fade_out = np.minimum(1.0, np.arange(COUNT)[::-1] / sample_count(0.20))
    mix *= fade_in[:, None] * fade_out[:, None]
    peak = float(np.max(np.abs(mix)))
    if peak > 0:
        mix *= 0.85 / peak
    peak = float(np.max(np.abs(mix)))
    pcm = np.clip(mix, -1.0, 1.0)
    wavfile.write(OUTPUT, SR, (pcm * 32767.0).astype(np.int16))

    rms = float(np.sqrt(np.mean(pcm**2)))
    print(f"output={OUTPUT}")
    print(f"duration={COUNT / SR:.6f}s peak={20 * math.log10(max(peak, 1e-12)):.2f}dB RMS={20 * math.log10(max(rms, 1e-12)):.2f}dB")


if __name__ == "__main__":
    main()
