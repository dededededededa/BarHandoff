'use strict';
const fs=require('node:fs'),path=require('node:path');
// The DAW loads the extension as one blob, with no relative imports or CDN.
module.exports=function clientSource(){
  const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
  const parser=read('vendor/marked/marked.umd.js').replace(/\/\/# sourceMappingURL=.*$/m,'');
  return 'const markdown=(()=>{const exports={},module={exports};\n'+parser+
    '\nreturn module.exports;})();\n'+read('panel.js');
};
