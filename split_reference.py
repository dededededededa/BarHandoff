"""Run AI DAW's installed HTDemucs model before making changes to the open project."""
from contextlib import ExitStack
from pathlib import Path
import os
import sys
import wave
import numpy as np
import onnxruntime as ort
from scipy.fft import rfft, irfft

# htdemucs-ort-v1 interface, cf. AI DAW 1.9.2 crates/local-ai/src/models/demucs.rs
# Stereo PCM + [L.real, L.imag, R.real, R.imag] spectrum. The outputs sum in time.
SR, SIZE, FFT, HOP = 44100, 343980, 4096, 1024
WINDOW = np.hanning(FFT).astype('f')
STEMS = ('drums', 'bass', 'other', 'vocals')


def infer(session, signal):
    padded = np.pad(signal, ((0, 0), (FFT // 2, FFT // 2)))
    frames = np.lib.stride_tricks.sliding_window_view(padded, FFT, axis=1)[:, ::HOP]
    spectrum = rfft(frames * WINDOW, axis=-1)[:, :, :-1].transpose(0, 2, 1)
    features = np.stack((spectrum.real, spectrum.imag), axis=1).reshape(1, 4, FFT // 2, -1)
    freq, audio = session.run(['output', 'add_67'], {'input': signal[None], 'x': features})
    complex_bins = freq[0, :, ::2] + 1j * freq[0, :, 1::2]
    blocks = irfft(complex_bins.transpose(0, 1, 3, 2), n=FFT, axis=-1)
    restored = np.zeros((4, 2, SIZE + FFT), dtype='f')
    denom = np.zeros(SIZE + FFT, dtype='f')
    for i in range(blocks.shape[2]):
        cut = slice(i * HOP, i * HOP + FFT)
        restored[:, :, cut] += blocks[:, :, i] * WINDOW
        denom[cut] += WINDOW ** 2
    cut = slice(FFT // 2, FFT // 2 + SIZE)
    out = audio[0] + restored[:, :, cut] / denom[cut]
    if not np.isfinite(out).all():
        raise ValueError("non-finite output")
    return out


def split(source, model, folder):
    options = ort.SessionOptions()
    options.intra_op_num_threads = min(6, max(1, (os.cpu_count() or 4) // 2))
    session = ort.InferenceSession(str(model), options, providers=['CPUExecutionProvider'])
    step = SIZE // 2
    fade = np.linspace(0, 1, step, dtype='f')
    with ExitStack() as files:
        song = files.enter_context(wave.open(str(source), 'rb'))
        total = song.getnframes()
        if song.getparams()[:3] != (2, 2, SR) or not 0 < total <= 600 * SR:
            raise ValueError("expected 44.1 kHz stereo PCM16, at most 10 minutes")
        outputs = [files.enter_context(wave.open(str(folder / (part + '.wav')), 'wb')) for part in STEMS]
        for output in outputs:
            output.setparams(song.getparams())
        tail = None
        for pos in range(0, total, step):
            song.setpos(pos)
            data = np.frombuffer(song.readframes(SIZE), '<i2').reshape(-1, 2)
            block = np.zeros((2, SIZE), dtype='f')
            block[:, :len(data)] = data.T / 32768.0
            parts = infer(session, block)
            if tail is not None:
                parts[:, :, :step] = parts[:, :, :step] * fade + tail * (1 - fade)
            # Crossfade the shared 50% to avoid a click between model windows.
            last = total - pos <= SIZE
            count = total - pos if last else step
            for track, output in zip(parts, outputs):
                pcm = np.rint(track[:, :count].T * 32768).clip(-32768, 32767).astype('<i2')
                output.writeframesraw(pcm.tobytes())
            print(round(100 * (pos + count) / total), flush=True)
            if last:
                break
            tail = parts[:, :, step:].copy()


if __name__ == "__main__":
    split(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
