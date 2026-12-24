// Exercise the repository's pure history overlay with local public evidence.
const fs=require('node:fs');
const src=fs.readFileSync(__dirname+'/../assets/js/market-intelligence.js','utf8');
function part(a,b){
 const i=src.indexOf(a), j=src.indexOf(b,i);
 if(i<0||j<=i)throw Error(a);
 return src.slice(i,j);
}
const overlay=new Function('fiData',
 part('const fiNum=', '\n')+part('function fiSecLink(', '\n')+
 part('function fiQ4Missing(', 'function fiQuarterRows(')+
 part('const fiQ4CommonScope=', 'function fiRows(')+
 'return fiDirectQ4(fiData,fiComputeQuarterRows())');
const data=JSON.parse(fs.readFileSync(0,'utf8'));
process.stdout.write(JSON.stringify(data.map(overlay)));
