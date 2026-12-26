'use strict';
// Pause only. Never toggle playback, change the project, or launch AI DAW.
const {Daw}=require('./workstation.cjs');
const {setTimeout:wait}=require('node:timers/promises');
async function pause(){
  const daw=await new Daw().start();
  await daw.call('transport_pause');
  for(let i=0;i<26;i++){
    await wait(40);
    const t=await daw.call('get_transport');
    if(t.available && t.playing===false){
      await wait(95);
      const after=await daw.call('get_transport');
      if(after.available && after.playing===false && t.position_frames===after.position_frames)return;
    }
  }
  throw Error('Pause not confirmed');
}
pause().then(()=>console.log('AI DAW paused.')).catch(()=>{
  console.error('Could not confirm pause. Check that AI DAW and its local MCP are running.');
  process.exitCode=1;
});
