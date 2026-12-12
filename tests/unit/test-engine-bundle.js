'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {bundle,target,parts}=require('../../engine-src/build.cjs');
test('all eleven source units parse and generate the exact reviewed engine artifact',()=>{
 assert.equal(parts.length,11);
 for(const name of parts)new vm.Script(fs.readFileSync(require('node:path').join(__dirname,'../../engine-src',name),'utf8'),{filename:name});
 assert.ok(bundle().equals(fs.readFileSync(target)));
});
