'use strict';
// A deterministic, byte-preserving bundle: the browser, worker and evaluator
// continue consuming one artifact without new loader or deployment dependencies.
const fs=require('node:fs'),path=require('node:path');
const parts=[
  "indicators.js",
  "data-quality.js",
  "structural-policy.js",
  "market-contract.js",
  "adaptive-structure.js",
  "strike-selector.js"
];
const bundle=()=>Buffer.concat(parts.map(p=>fs.readFileSync(path.join(__dirname,p))));
const target=path.resolve(__dirname,'../v9-engine-refactor.js');
if(require.main===module){
 const args=process.argv.slice(2);
 if(args.length!==1||!['--check','--write'].includes(args[0]))throw Error('Use --check or --write');
 if(args[0]==='--write')fs.writeFileSync(target,bundle());
 else if(!fs.readFileSync(target).equals(bundle()))throw Error('Engine bundle differs from reviewed source modules');
}
module.exports={bundle,target,parts};
