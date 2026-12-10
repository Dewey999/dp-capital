'use strict';
// Rehydrate local classic application scripts for source-level regression tests.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
module.exports=function readDashboard(){
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 return html.replace(/<script\b([^>]*\bsrc="(assets\/js\/[a-z-]+\.js)(?:\?v=[^"]*)?"[^>]*)>\s*<\/script>/g,(_,attrs,src)=>'<script'+attrs+'>'+fs.readFileSync(path.join(root,src),'utf8')+'</script>');
};
