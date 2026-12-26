"""Decode local audio or unpack a bounded audio-only sample pack. No network."""
import json
import math
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile

RATE = 22050
HOP = 256
TYPES = {".wav", ".mp3", ".ogg", ".m4a", ".flac", ".sf2", ".sf3"}


def unpack(source, folder):
    """Never use archive paths or trust their declared sizes."""
    files = []
    total = 0
    with zipfile.ZipFile(source) as archive:
        if len(archive.infolist()) > 4096:
            raise ValueError("压缩包文件太多")
        for item in archive.infolist():
            title = Path(item.filename).name
            suffix = Path(title).suffix.lower()
            if item.is_dir() or suffix not in TYPES or title.startswith("._"):
                continue
            if item.flag_bits & 1 or item.file_size > 128 * 1024**2:
                raise ValueError("包内文件加密或过大")
            if len(files) >= 256 or total + item.file_size > 256 * 1024**2:
                raise ValueError("一次最多 256 个音频，解压后总量上限 256 MB")
            target = folder / (str(len(files)) + suffix)
            with archive.open(item) as src, target.open("xb") as dst:
                while chunk := src.read(65536):
                    total += len(chunk)
                    if total > 256 * 1024**2:
                        raise ValueError("超出解压大小限制")
                    dst.write(chunk)
            files.append({"title": title[:150], "file": target.name})
    if not files:
        raise ValueError("ZIP 中没有支持的音频或音色文件")
    return files


def decode(file, offset, seconds):
    exe = shutil.which("ffmpeg")
    if not exe:
        import imageio_ffmpeg
        exe = imageio_ffmpeg.get_ffmpeg_exe()
    # Restrict demuxers to individual media formats, no playlists or network.
    args = [exe, "-hide_banner", "-nostdin", "-v", "error", "-protocol_whitelist",
            "file,pipe", "-format_whitelist", "wav,mp3,ogg,mov,flac", "-ss", str(offset),
            "-i", str(file), "-map", "0:a:0", "-vn", "-sn", "-t", str(seconds),
            "-ac", "1", "-ar", str(RATE), "-f", "f32le", "pipe:1"]
    raw = subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                         timeout=45, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if raw.returncode or not raw.stdout:
        raise ValueError("不能解码或这个起点没有声音，请换 WAV 或缩短起始秒数")
    return raw.stdout


def tempo(flux):
    from scipy import signal
    import numpy as np
    step = RATE / HOP
    x = np.maximum(0, flux - np.median(flux))
    if len(x) < 3 * step or x.max() < 1e-5:
        return None, 0
    peaks, _ = signal.find_peaks(x, distance=int(0.09 * step), prominence=x.max() * .075)
    if len(peaks) < 4:
        return None, 0
    pulses = np.zeros_like(x)
    pulses[peaks] = np.sqrt(x[peaks] / x.max())
    pulses = signal.convolve(pulses, signal.windows.gaussian(11, 1.6), mode="same")
    ac = signal.correlate(pulses, pulses, mode="full", method="fft")[len(x)-1:]
    ac /= max(ac[0], 1e-9)
    grid = np.arange(60, 191, .1)
    lags = step * 60 / grid
    scores = sum(w * np.interp(lags * k, np.arange(len(ac)), ac, right=0)
                 for k, w in [(1, 1.), (2, .55), (3, .35), (4, .2)])
    scores *= np.exp(-.5 * (np.log2(grid / 110) / .83)**2)
    idx = int(scores.argmax())
    if scores[idx] < .12:
        return None, 0
    bpm = round(float(grid[idx]), 1)
    period = 60 * step / bpm
    phase = np.remainder(peaks, period)
    weights = np.array([np.sum(pulses[peaks] * np.exp(-.5 * (
        ((phase - i + period / 2) % period - period / 2) / 2.5)**2)) for i in range(round(period))])
    start = weights.argmax() / step
    if start > 60 / bpm - .05:
        start = 0.
    return {"bpm": bpm, "half_double": round(bpm * (2 if bpm < 96 else .5), 1),
            "pulse_strength": round(float(scores[idx] / 2.1), 3)}, start


def analyze(file, offset, seconds):
    import numpy as np
    raw = decode(file, offset, seconds)
    y = np.nan_to_num(np.frombuffer(raw, dtype="<f4"), nan=0., posinf=0., neginf=0.)
    duration = len(y) / RATE
    def db(v):
        return round(20 * math.log10(max(float(v), 1e-6)), 1)
    report = {"offset_seconds": offset, "analyzed_seconds": round(duration, 3),
              "limit_reached": duration >= seconds - .01, "peak_dbfs": db(np.max(np.abs(y))),
              "rms_dbfs": db(np.sqrt(np.mean(y*y)))}
    if report["peak_dbfs"] < -75:
        return {**report, "warning": "近乎静音，未估算速度、和弦与调性"}
    nfft = 4096
    win = np.hanning(nfft).astype("f")
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(y, nfft // 2), nfft)[::HOP]
    freq = np.fft.rfftfreq(nfft, 1/RATE)
    mid = (freq >= 55) & (freq <= 2500)
    ii = np.flatnonzero(mid)
    freqs = freq[mid]
    bands = [25, 125, 350, 2000, 6000, RATE // 2]
    energies, chromas, fluxes, transients, levels = [], [], [], [], []
    prev = np.zeros(len(freq))
    for i in range(0, len(frames), 256):
        mag = np.abs(np.fft.rfft(frames[i:i+256] * win, axis=1))
        power = mag**2
        energies.append(np.stack([power[:, (freq >= a) & (freq < b)].sum(1)
                                  for a, b in zip(bands, bands[1:])], axis=1))
        spec = np.log1p(mag * 6)
        delta = np.maximum(0, np.diff(spec, axis=0, prepend=prev[None]))
        prev = spec[-1]
        fluxes.append(delta.mean(1))
        transients.append(np.stack([delta[:, freq < 150].mean(1), delta[:, freq > 5500].mean(1)], axis=1))
        levels.append(power.sum(1))
        # Sub-bin spectral peak interpolation maps pitched content to 12 chroma bins.
        a, b, c = mag[:, ii-1], mag[:, ii], mag[:, ii+1]
        row, col = np.nonzero((b > a) & (b > c) & (b > .07 * b.max(1, keepdims=True)))
        shift = .5 * (a[row, col] - c[row, col]) / (a[row, col] - 2*b[row, col] + c[row, col])
        midi = 69 + 12 * np.log2((freqs[col] + shift * RATE / nfft) / 440)
        chroma = np.zeros((len(mag), 12))
        np.add.at(chroma, (row, np.rint(midi).astype(int) % 12), b[row, col]**.72)
        chromas.append(chroma)
    chroma = np.concatenate(chromas)
    energy = np.concatenate(energies).sum(0)
    report["energy_percent_25_125_350_2000_6000_11025Hz"] = (energy.astype(float) / max(energy.sum(), 1e-8) * 100).round(1).tolist()
    pulse, phase = tempo(np.concatenate(fluxes))
    report["tempo_estimate"] = pulse
    report["first_pulse_seconds"] = round(offset + phase, 3) if pulse else None
    levels = np.concatenate(levels)
    from scipy.signal import find_peaks
    def attacks(x):
        peaks, _ = find_peaks(x, distance=7, prominence=x.max() * .18)
        return [round(offset + p*HOP/RATE, 3) for p in peaks[:32]]
    trans = np.concatenate(transients)
    report["low_high_attack_seconds"] = [attacks(trans[:, j]) for j in (0, 1)]
    notes = "C C# D D# E F F# G G# A A# B".split()
    chroma /= np.maximum(chroma.sum(1, keepdims=True), 1e-8)
    hist = chroma.sum(0)
    profiles = [[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],
                [6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17]]
    triads = [(notes[r] + suf, (r + np.array([0, third, 7])) % 12)
              for r in range(12) for suf, third in [("",4), ("m",3)]]
    if duration >= 3 and hist.std() > 0 and (hist > .06 * hist.sum()).sum() >= 4:
        keys = [(round(float(np.corrcoef(hist, np.roll(p, r))[0, 1]), 2), notes[r] + (" minor" if k else " major"))
                for r in range(12) for k, p in enumerate(profiles)]
        report["key_candidates_correlation"] = sorted(keys, reverse=True)[:3]
        chunks = []
        step = 4 * 60 / pulse["bpm"] if pulse else 2
        for t in np.arange(phase, duration, step):
            if duration - t < step * .5:
                break
            part = chroma[int(t*RATE/HOP):int((t+step)*RATE/HOP)].sum(0)
            part /= max(part.sum(), 1e-9)
            best, name = max((float(part[ix].sum() + .08 * part[ix[0]]), label) for label, ix in triads)
            chunks.append([round(offset+t, 2), name if best > .36 else "?"])
        report["triad_estimates_seconds"] = chunks
    count = min(48, max(1, int(duration/4)))
    report["energy_sections_seconds_relative_dB"] = [
        [round(offset + i*duration/count, 2), db(np.sqrt(section.mean()/max(levels.max(), 1e-9)))]
        for i, section in enumerate(np.array_split(levels, count))]
    report["limits"] = "估算。半速/倍速均可能。每四拍或2秒估算大/小三和弦，未识别小节重拍。频段和瞬态仅支持推测乐器，不能确认原音色、插件或分轨。"
    return report


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    op, filename, *args = sys.argv[1:]
    source = Path(filename)
    if op == "unpack":
        result = unpack(source, Path(args[0]))
    elif op == "check":
        result = {"valid": bool(decode(source, 0, 1))}
    elif op == "analyze":
        result = analyze(source, float(args[0]), float(args[1]))
    else:
        raise ValueError("unknown operation")
    print(json.dumps(result, ensure_ascii=False, allow_nan=False))
