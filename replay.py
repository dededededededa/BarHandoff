"""Local note transcription and re-performance. Only a requested vocal may be audio."""
from itertools import groupby
import json
import os
from pathlib import Path
from struct import pack
import sys

import numpy as np
from scipy import signal
import soundfile as sf


PATCHES = ('主旋律', '和弦', '低音', '鼓组', '铺底', '回答')
BANK_ID = '32841f39'
RATE = 22050


def varint(n):
    out = [n & 127]
    n >>= 7
    while n:
        out.insert(0, (n & 127) | 128)
        n >>= 7
    return bytes(out)


def midi_chunk(events):
    stream = bytearray()
    prev = 0
    for tick, _, event in sorted(events):
        stream.extend(varint(tick - prev) + event)
        prev = tick
    stream.extend(b'\x00\xff\x2f\x00')
    return b'MTrk' + pack('>I', len(stream)) + stream


def save_midi(song, dest):
    """Standard MIDI 1 with named parts, tempo and kit on channel ten."""
    tempo = round(60000000 / song['transport']['tempo'])
    chunks = [midi_chunk([(0, 0, b'\xff\x51\x03' + tempo.to_bytes(3, 'big')),
                          (0, 1, b'\xff\x58\x04\x04\x02\x18\x08')])]
    for tr in song['tracks']:
        index = tr['id'] - 1
        if not tr['instrument'] or not tr['clips']:
            continue
        ch = [0, 1, 2, 9, 4, 5][index]
        title = [b'Air Lead', b'Pulse Keys', b'Round Sub', b'Kit', b'Haze', b'Answer'][index]
        events = [(0, 0, b'\xff\x03' + varint(len(title)) + title),
                  (0, 1, bytes([192 + ch, [79, 4, 38, 0, 89, 62][index]]))]
        for clip in tr['clips']:
            for note in clip['notes']:
                start = clip['start'] + note['start']
                tick = round(480 * start)
                end = max(tick+1, round(480 * (start+note['duration'])))
                events.append((tick, 3, bytes([144+ch, note['pitch'], note['velocity']])))
                events.append((end, 2, bytes([128+ch, note['pitch'], 0])))
        chunks.append(midi_chunk(events))
    dest.write_bytes(b'MThd'+pack('>IHHH', 6, 1, len(chunks), 480)+b''.join(chunks))


def mono(path):
    x, sr = sf.read(path, dtype='float32', always_2d=True)
    if sr != 44100 or x.shape[1] != 2 or len(x) > sr*600:
        raise ValueError('Expected local stereo stems at 44100 Hz')
    return signal.resample_poly(x.mean(1), 1, 2)


def predict(x, model):
    # Overlapping Basic Pitch windows. Map each frame back to its actual time
    # instead of accumulating the small difference between hop and window size.
    duration = len(x)/RATE
    windows = np.lib.stride_tricks.sliding_window_view(
        np.pad(x, (3840, 43844)), 43844)[::36164, :, None]
    output, times = [], []
    for j in range(0, len(windows), 8):
        block = np.ascontiguousarray(windows[j:j+8])
        note, onset = model.run(['StatefulPartitionedCall:2', 'StatefulPartitionedCall:1'],
                                {model.get_inputs()[0].name: block})
        output.append(np.stack([note, onset])[:, :, 15:-15, :].reshape(2, -1, 88))
        times.extend((np.arange(j, j+len(block))[:, None]*36164+np.arange(142)*256).ravel()/RATE)
    times = np.array(times)
    return times[times < duration], np.concatenate(output, axis=1)[:, times < duration]


def tonal(x, model, bpm, baseline, bass=False):
    """Join half-beat salience peaks, retaining re-attacks and dynamics."""
    step = 30/bpm
    times, (notes, attacks) = predict(x, model)
    picked = []
    size = 8192
    bins = 440*2**((np.arange(21, 109)-69)/12)*size/RATE
    freq = np.arange(size//2+1)*RATE/size
    for k, start in enumerate(np.arange(0, len(x)/RATE, step)):
        at = round(start*RATE)
        s = x[at:at+min(size, round(step*RATE))]
        row = {}
        picked.append(row)
        if len(s)<240 or np.std(s)<baseline*.019:
            continue
        spec = abs(np.fft.rfft(np.hanning(len(s))*s, n=size))
        a, b = np.searchsorted(times, [start, start+step])
        if b<=a or spec.max()<.001:
            continue
        peaks = signal.find_peaks(spec, height=spec.max()*.07)[0]
        if not len(peaks):
            continue
        local = notes[a:b].mean(0)*.65 + notes[a:b].max(0)*.35
        onset = attacks[a:min(b, a+6)].max(0)
        strength = np.interp(bins, np.arange(len(spec)), spec)/spec.max()
        score = local + .46*strength**.65
        bright = float(spec[freq>1100].sum()/max(spec.sum(), 1e-7))
        for j in np.argsort(-score):
            p = int(j)+21
            if bass and p>51 or not bass and not 34<=p<=97:
                continue
            if min(abs(peaks-bins[j]))>max(1.0, bins[j]*.026):
                continue
            if strength[j]<.12 or (local[j]<.23 and strength[j]<.38):
                continue
            if any(abs(p-q)<2 for q in row):
                continue
            if bass and p>=33 and strength[j-12]>.48 and local[j-12]>.24:
                p -= 12
            vel = np.clip(94*(np.std(s)/baseline)**.33*strength[j]**.26, 36, 119)
            row[p] = (vel, onset[j], bright)
            if len(row)>=(1 if bass else 5):
                break
    for p in sorted(set().union(*picked)):
        i = 0
        while i<len(picked):
            if p not in picked[i]:
                i += 1
                continue
            a = i
            i += 1
            while (i<len(picked) and p in picked[i] and
                   picked[i][p][1]<.53 and i-a<6 and i%8):
                i += 1
            velocity, _, bright = np.mean([r[p] for r in picked[a:i]], axis=0)
            if bass:
                part = 2
            elif p>=68 or (len(picked[a])==1 and p>=54):
                part = 0
            elif i-a>=4:
                part = 4
            elif bright>.21 and p>=52:
                part = 5
            else:
                part = 1
            yield part, a/2, (i-a)*.49, p, round(velocity)


def percussion(x, bpm, baseline):
    # Low and high transients at 5.8 ms resolution, grouped only when coincident.
    curves = []
    for lo, hi in [(26,135),(145,2300),(4800,10000)]:
        filtered = signal.sosfilt(signal.butter(3, (lo,hi), fs=RATE, btype='bandpass', output='sos'), x)
        e = np.sqrt(np.mean(np.pad(filtered,(0,128-len(filtered)%128)).reshape(-1,128)**2, axis=1))
        curves.append(np.convolve(e, np.ones(3)/3, mode='same'))
    hits = []
    for i,e in enumerate(curves):
        threshold = max(.09*e.max(), baseline*(.095 if i==2 else .26))
        for j in signal.find_peaks(e, distance=14, height=threshold, prominence=threshold*.73)[0]:
            if i==1 and curves[0][j]>e[j]*1.7:
                continue
            if i==2 and curves[1][j]>e[j]*4:
                continue
            a = j
            while a>0 and j-a<9 and e[a-1]>.23*e[j]:
                a -= 1
            hits.append((max(0, round(a*128/RATE*bpm/60*32)/32), (36,38,42)[i],
                         int(48+(74 if i==0 else 53)*np.sqrt(e[j]/e.max()))))
    for start,key,vel in sorted(hits):
        yield 3,start,.17,key,vel

def plugin(name, **params):
    return dict(plugin_id='builtin.'+name, params=params, state=[])


def arrange(title, bpm, events, seconds, bank, vocal):
    groups = [{} for _ in PATCHES]
    for i,start,duration,key,velocity in sorted(events):
        anchor = start if i==3 else int(start//4)*4
        groups[i].setdefault(anchor,[]).append((key,start-anchor,duration,velocity))
    tracks = []
    clip_id = note_id = 0
    for i, group in enumerate(groups):
        if not group:
            continue
        synth = [plugin('synth', wave=2, attack=.035, release=.38, fm=.13),
                 plugin('synth', wave=3, sustain=.26, decay=.18, cutoff=.46),
                 plugin('synth', wave=2, attack=.015, release=.09, sub=.34),
                 plugin('drums'),plugin('synth.pad'),plugin('synth', wave=3, decay=.2, sustain=.1)][i]
        if bank:
            synth = dict(plugin_id=f'sf2.user.{BANK_ID}.0.{i}', params={}, state=[])
        effects = [] if i in (2,3) else [plugin('reverb',mix=[.29,.13,0,0,.32,.19][i],damp=.5,size=.61)]
        if i==0:
            effects.insert(0,plugin('delay',time=45/bpm,feedback=.29,mix=.14))
        gain = [1,0,6,10,2,3][i] if bank else [-6,-8,-4,-3,-13,-8][i]
        track = dict(id=i+1,name=PATCHES[i],instrument=synth,effects=effects,clips=[],
                     mixer=dict(gain_db=gain,pan=0,mute=False,solo=False))
        anchors = sorted(group)
        for idx, a in enumerate(anchors):
            length = 4 if i!=3 else min(.19, anchors[idx+1]-a if idx+1<len(anchors) else .19)
            clip_id += 1
            notes = []
            for key,start,duration,velocity in group[a]:
                note_id += 1
                notes.append(dict(id=note_id,pitch=key,start=start,duration=min(duration,length-start),
                                  velocity=velocity,volume=127))
            track['clips'].append(dict(id=clip_id,start=a,length=length,notes=notes))
        tracks.append(track)
    if not note_id:
        raise ValueError('No pitched or percussive events')
    if vocal:
        clips = []
        end = seconds*bpm/60
        for a in range(0, int(np.ceil(end)), 8):
            clip_id += 1
            clips.append(dict(id=clip_id,start=a,length=min(8,end-a),notes=[],
                              audio=dict(path=str(vocal),offset_frames=round(a*60/bpm*48000))))
        tracks.append(dict(id=7,name='原唱 · 可静音',instrument=None,clips=clips,effects=[],
                           mixer=dict(gain_db=-1,pan=0,mute=False,solo=False)))
    return dict(name=title+' · 重新演奏',transport=dict(tempo=bpm,time_sig_num=4,time_sig_den=4),
                master=dict(gain_db=0,pan=0,mute=False,solo=False),
                master_effects=[plugin('limiter',ceiling=-1.2,release=72,lookahead=5)],tracks=tracks)


def render(job, dest):
    import onnxruntime as ort
    model_path = Path(os.environ['LOCALAPPDATA'])/'AI DAW/models/basic-pitch-nmp.onnx'
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 3
    opts.inter_op_num_threads = 1
    model = ort.InferenceSession(str(model_path), opts, providers=['CPUExecutionProvider'])
    stems = job['stems']
    bpm = float(job['bpm'])
    if not 30<=bpm<=260:
        raise ValueError('Tempo out of range')
    signals = {k:mono(stems[k]) for k in ('drums','bass','other')}
    n = len(signals['other'])
    assert n>0 and all(len(x)==n for x in signals.values())
    def level(x):
        count = max(1,int(len(x)//(RATE*.1)))
        return float(np.percentile(np.std(x[:len(x)//count*count].reshape(count,-1),axis=1),99))
    levels = {k:level(v) for k,v in signals.items()}
    peak = max(levels.values())
    notes = []
    for part, progress in zip(('drums','bass','other'),(10,30,55)):
        print(progress,flush=True)
        baseline = levels[part]
        if baseline<max(.0005,peak*.015):
            continue
        x = signals[part]
        if part=='drums':
            notes.extend(percussion(x,bpm,baseline))
        else:
            notes.extend(tonal(x,model,bpm,baseline,bass=part=='bass'))
    print(90,flush=True)
    vocal = None
    if job['keepVocal']:
        voice, r = sf.read(stems['vocals'],dtype='float32',always_2d=True)
        if len(voice)>r*600 or r!=44100:
            raise ValueError('Invalid vocal stem')
        if np.std(voice)>.0005:
            vocal = dest/'原唱.wav'
            sf.write(vocal,signal.resample_poly(voice,160,147,axis=0),48000,subtype='PCM_24')
    project = arrange(job['title'],bpm,notes,n/RATE,job['bank'],vocal)
    save_midi(project,dest/'重演.mid')
    (dest/'重演.json').write_text(json.dumps(project,ensure_ascii=False,allow_nan=False,indent=2),encoding='utf8')


if __name__=='__main__':
    render(json.load(sys.stdin.buffer),Path(sys.argv[1]))
