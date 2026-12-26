'use strict';
// Deterministic 4-bar exercise. The tests never read the user's recordings.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {after} = require('node:test');
module.exports = function makeExercise() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'barhandoff-'));
  const file = path.join(dir, 'exercise.wav');
  after(() => { fs.rmSync(file, {force: true}); fs.rmdirSync(dir); });
  const rate = 44100, beat = 60 / 88, count = Math.round(16 * beat * rate);
  const b = Buffer.alloc(44 + count * 2);
  b.write('RIFF'); b.writeUInt32LE(b.length-8, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(2 * count, 40);
  const bars = [[50,62,65,69],[46,58,62,65],[43,55,58,62],[45,57,61,64]];
  const tau = 2 * Math.PI;
  let seed = 4242;
  for (let i=0; i<count; i++) {
    const t=i/rate, step=Math.floor(t/beat), u=t-step*beat;
    const notes=bars[Math.floor(step/4)];
    const env=Math.min(1, u*400, (beat-u)*90) * Math.exp(-2.4*u);
    const voice=m=>Math.sin(tau * 440 * 2**((m-69)/12) * u);
    const keys=env * (0.11*(voice(notes[1])+voice(notes[2])+voice(notes[3]))+
      0.16*voice(notes[0]-12)+0.09*voice(notes[0]));
    seed=(1664525*seed+1013904223)>>>0;
    const click=(seed/2147483648-1)*0.2*Math.exp(-70*u);
    const kick=0.29*Math.exp(-20*u)*Math.sin(tau*(54*u+2*(1-Math.exp(-45*u))));
    b.writeInt16LE(Math.round(30000*(keys+click+kick)),44+i*2);
  }
  fs.writeFileSync(file,b);
  return file;
};
