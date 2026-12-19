'use strict';
// Prepare a fresh LOCAL build context only; no build, push, deploy or secret access.
const fs=require('node:fs'),path=require('node:path');
const {frozen,hash}=require('./score.cjs');
const [root,manifest,out]=process.argv.slice(2);
if(!root||!manifest||!out||process.argv.length!==5)throw Error('usage: node prepare-image-context.cjs FROZEN_ROOT UNIVERSE_JSON NEW_BUILD_DIRECTORY');
frozen(root);
if(hash(JSON.parse(fs.readFileSync(manifest,'utf8')))!=='13a18d060cc6660c8dc4e3c1cfabb2fab0cf95932c36727a99365b1c01f7f798')throw Error('manifest mismatch');
fs.mkdirSync(out,{mode:0o700});fs.mkdirSync(path.join(out,'frozen/assets/js'),{recursive:true});
for(const p of ['v9-engine-refactor.js','assets/js/exchange-calendar.js'])fs.copyFileSync(path.join(root,p),path.join(out,'frozen',p),fs.constants.COPYFILE_EXCL);
fs.copyFileSync(manifest,path.join(out,'frozen','universe.json'),fs.constants.COPYFILE_EXCL);
for(const p of ['score.cjs','evidence.cjs','cloud-runner.cjs','Dockerfile'])fs.copyFileSync(path.join(__dirname,p),path.join(out,p),fs.constants.COPYFILE_EXCL);
console.log('Prepared verified public-code-only build context. Supply a reviewed pinned Node 22 image digest at build time.');
