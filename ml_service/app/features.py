"""Factory Doctor v1 feature contract for 2,048 Hz, one-second vibration records."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from scipy.signal import find_peaks, welch
from scipy.stats import kurtosis, skew

SAMPLE_RATE_HZ = 2048
SAMPLE_COUNT = 2048
EPSILON = 1e-12


def extract_features(signal: list[float], metadata: dict[str, Any], bearing_orders: dict[str, float]) -> pd.DataFrame:
    """Reproduce the v1 time/FFT inputs before its saved sklearn preprocessor."""
    x = np.asarray(signal, dtype=np.float64)
    if x.shape != (SAMPLE_COUNT,) or not np.isfinite(x).all():
        raise ValueError("Signal must contain 2,048 finite samples")
    rms = float(np.sqrt(np.mean(x**2)))
    centered = x - np.mean(x)
    windowed = centered * np.hanning(x.size)
    frequencies = np.fft.rfftfreq(x.size, d=1 / SAMPLE_RATE_HZ)[1:]
    power = np.abs(np.fft.rfft(windowed))[1:] ** 2
    total_power = float(np.sum(power) + EPSILON)
    probabilities = power / total_power
    centroid = float(np.sum(frequencies * power) / total_power)
    peaks, _ = find_peaks(power, prominence=float(np.max(power) * 0.01))
    strongest = np.argsort(power[peaks])[-3:][::-1]
    top = np.zeros(3)
    for index, peak_index in enumerate(strongest):
        top[index] = frequencies[peaks[peak_index]]
    psd_frequencies, psd = welch(centered, fs=SAMPLE_RATE_HZ, window="hann", nperseg=x.size, scaling="density")
    shaft_hz = float(metadata["rpm"]) / 60.0

    def band_power(order: float) -> float:
        # V1 uses physical bearing fault frequencies, preserving a +/- 2 Hz FFT band.
        target = shaft_hz * order
        mask = np.abs(frequencies - target) <= 2.0
        return float(np.sum(power[mask])) if np.any(mask) else 0.0

    values: dict[str, Any] = {
        "mean": float(np.mean(x)), "rms": rms, "peak_to_peak": float(np.ptp(x)),
        "peak": float(np.max(np.abs(x))), "crest_factor": float(np.max(np.abs(x)) / (rms + 1e-8)),
        "skewness": float(skew(x)), "kurtosis": float(kurtosis(x, fisher=False)),
        "dominant_freq": float(frequencies[np.argmax(power)]), "spectral_centroid": centroid,
        "spectral_bandwidth": float(np.sqrt(np.sum(power * (frequencies - centroid) ** 2) / total_power)),
        "spectral_entropy": float(-np.sum(probabilities * np.log(probabilities + EPSILON)) / np.log(len(probabilities))),
        "peak_freq_2": float(top[1]), "peak_freq_3": float(top[2]),
    }
    for name in ("bpfo", "bpfi", "bsf", "ftf"):
        energy = band_power(float(bearing_orders[f"{name}_order"]))
        values[f"{name}_band_power"] = energy
        values[f"{name}_relative_power"] = energy / total_power
    values.update(metadata)
    return pd.DataFrame([values])
