"""Original synthetic sound bank. This generator takes no audio input."""
from pathlib import Path
from struct import pack
import math
import sys

import numpy as np
from scipy.signal import butter, sosfilt

SR = 32000
TAU = math.tau


def env(t, attack, decay, hold=0):
    return (1-np.exp(-t/attack)) * np.exp(-np.maximum(t-hold, 0)/decay)


def pitched(kind, key, side):
    """Oscillators for each note, not fragments of a performance."""
    f = 440 * 2**((key-69)/12)
    t = np.arange(round(SR*[3.1, 1.18, 5, 0, 4.2, 1.29][kind]))/SR
    seed = np.random.default_rng(311*key+kind*10+side)
    theta = TAU*seed.random()
    s = np.sin
    if kind == 0:  # high airy whistle with a soft upward scoop
        p = TAU*f*(t*(1+side*.002)-.00063*(1-np.exp(-34*t)))
        p += .52*s(TAU*4.5*t+theta)*(1-np.exp(-5*t))
        dry = s(p+.21*s(2*p))+.09*s(2*p+1.2)
        breath = sosfilt(butter(2,[f*.9,f*1.8],fs=SR,btype='bandpass',output='sos'),seed.normal(size=t.size))
        y = ((.84+.14*s(9*t+theta))*dry+.11*breath)*env(t,.061,1.1,.22)
    elif kind == 1:  # muted keys, gently flat at the top of their register
        p = TAU*f*t*(1+side*.0045-.007*(key>57))+.17*s(TAU*.81*t+theta)
        y = (s(p+theta)+.12*s(2*p+theta)+.055*s(3*p+theta))*env(t,.005,.307,.023)
        y += .17*s(2*p+.4*s(4*p))*env(t,.003,.055)
    elif kind == 2:  # sub with audible 2nd / 3rd harmonics even on small speakers
        p = TAU*f*(t*.994+.0021*(1-np.exp(-16*t)))
        y = np.tanh(1.23*(s(p)+.78*s(2*p+.4)+.67*s(3*p+.75)+.27*s(4*p+.2)))
        y *= env(t,.037,1.9,.102)*(.9+.095*s(TAU*2.56*t))
    elif kind == 4:  # wide slow, almost choral layer
        p = TAU*f*t*(1+side*.004)+.64*s(TAU*(1.1+side*.17)*t+theta)
        y = (s(p+theta)+.33*s(2*p+theta)+.17*s(p*2.991))*env(t,.105,1.75,.4)
        y *= .79+.2*s(8.2*t+theta)
    else:  # bright, brassy answering stab
        p = TAU*f*(t*(1+side*.006)-.001*(1-np.exp(-t*23)))+.4*s(21*t+theta)
        y = (s(p+theta)+.39*s(2*p)+.2*s(3*p+theta)+.09*s(4*p))*env(t,.019,.23,.07)
        y *= .83+.15*s(13*t+theta)
    return y


def drum(key):
    t = np.arange(SR*2)/SR
    rng = np.random.default_rng(100+key)
    noise = rng.normal(size=len(t))
    s = np.sin
    if key == 36:
        p = TAU*(48*t+2.7*(1-np.exp(-t/.012)))
        y = np.tanh(3*s(p)*env(t,.001,.019,.004))
        y += .14*s(TAU*86*t)*env(t,.006,.069)+.06*noise*np.exp(-t/.002)
    elif key == 35:
        # The low answer after the downbeat, tuned to E1
        p = TAU*(41.21*t+.058*(1-np.exp(-t/.024)))
        y = np.tanh(1.64*s(p))*env(t,.009,.196,.056)
    elif key in (42, 46):
        n = sosfilt(butter(2,6400,fs=SR,btype='highpass',output='sos'),noise)
        y = (n+.31*s(TAU*8233*t)*s(TAU*4107*t))*env(t,.0011,.022 if key==42 else .131)
    elif key == 38:
        y = (s(TAU*195*t)+noise*.58)*env(t,.0009,.057)
    else:
        n = sosfilt(butter(2,[470,3900],fs=SR,btype='bandpass',output='sos'),noise)
        y = (n+.32*s(TAU*804*t))*env(t,.002,.025)
        y += .43*n*env(np.maximum(0,t-.031),.001,.037)
    return y[:int(SR*(1.6 if key==35 else .69))]


def chunk(tag, data):
    return tag+pack('<I',len(data))+data+b'\0'*(len(data)%2)


def list_chunk(tag, children):
    return chunk(b'LIST',tag+b''.join(chunk(k,v) for k,v in children))


def bank():
    names = ['Vapour Flute','Felt Pulse','Round Sub','Ice Kit','Wide Haze','Glass Stab']
    pcm, shdr, inst, igen, ibag, phdr, pbag, pgen = (bytearray() for _ in range(8))
    for kind,name in enumerate(names):
        phdr.extend(pack('<20sHHHIII',name.encode(),kind,0,kind,0,0,0))
        pbag.extend(pack('<HH',kind,0))
        pgen.extend(pack('<HH',41,kind))
        inst.extend(pack('<20sH',name.encode(),len(ibag)//4))
        keys = [[69,74,77,81,84,88],[34,36,38,41,43,45,48,50,53,55,57,58,60,62,64,66,69],
                [22,24,26,29,31,34,36,38],[35,36,37,38,42,46],
                [46,50,53,55,57,58,60,62,64,67],[46,48,50,53,55,57,60,62,65,69,72]][kind]
        for j,key in enumerate(keys):
            lo = 0 if j==0 else (keys[j-1]+key)//2+1
            hi = 127 if j==len(keys)-1 else (keys[j+1]+key)//2
            if kind==3:
                lo=hi=key
            for side in ([-1,1] if kind not in (2,3) else [0]):
                y = drum(key) if kind==3 else pitched(kind,key,side)
                y[-480:] *= np.linspace(1,0,480)
                x = np.rint(31200*y/np.max(abs(y))).astype('<i2')
                start=len(pcm)//2
                end=start+len(x)
                pcm.extend(x.tobytes()+bytes(92))
                ibag.extend(pack('<HH',len(igen)//4,0))
                rel = [.46,.094,.084,.065,.65,.205][kind]
                for op,v in [(43,lo+hi*256),(17,side*386),(38,round(1200*math.log2(rel))),
                             (53,len(shdr)//46)]:
                    igen.extend(pack('<HH',op,v & 65535))
                shdr.extend(pack('<20sIIIIIBbHH',f'{kind}-{key}-{side}'.encode(),start,end,
                                 start+16,end-16,SR,key,0,0,1))
    n=len(names)
    phdr.extend(pack('<20sHHHIII',b'EOP',0,0,n,0,0,0))
    pbag.extend(pack('<HH',n,0))
    inst.extend(pack('<20sH',b'EOI',len(ibag)//4))
    ibag.extend(pack('<HH',len(igen)//4,0))
    shdr.extend(b'EOS'+bytes(43))
    info=list_chunk(b'INFO',[(b'ifil',pack('<HH',2,1)),(b'isng',b'EMU8000\0'),(b'INAM',b'Ice Room 01\0')])
    samples=list_chunk(b'sdta',[(b'smpl',pcm)])
    presets=list_chunk(b'pdta',[(b'phdr',phdr),(b'pbag',pbag),(b'pmod',bytes(10)),(b'pgen',pgen+bytes(4)),
                               (b'inst',inst),(b'ibag',ibag),(b'imod',bytes(10)),(b'igen',igen+bytes(4)),(b'shdr',shdr)])
    return chunk(b'RIFF',b'sfbk'+info+samples+presets)


if __name__=='__main__':
    with Path(sys.argv[1]).open('xb') as file:
        file.write(bank())
