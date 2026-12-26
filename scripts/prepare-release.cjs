/* Run after each production frontend change, after bumping changed asset URLs.
   node scripts/prepare-release.cjs "Release note one" "Release note two"
   node scripts/prepare-release.cjs --check */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const file = p => path.join(root, p);
const read = p => fs.readFileSync(file(p), 'utf8');
const manifest = () => JSON.parse(read('release.json'));
const paths = ['index.html','client-services.js','analysis-worker-refactor.js','v9-engine-refactor.js',
  ...['app','database','auth'].map(part=>'assets/vendor/firebase/10.14.1/firebase-'+part+'-compat.js'),
  ...['assets/css','assets/js'].flatMap(dir => fs.readdirSync(file(dir)).filter(name => /\.(css|m?js)$/.test(name)).map(name => dir+'/'+name))].sort();
function fingerprint() {
  const hash = crypto.createHash('sha256');
  for (const p of paths) hash.update(p+'\0').update(fs.readFileSync(file(p))).update('\0');
  return hash.digest('hex');
}
const args = process.argv.slice(2);
if (args[0] === '--check') {
  const metadata = manifest(), html = read('index.html');
  if (!html.includes('<meta name="dp-build" content="'+metadata.version+'">') ||
      !html.includes('id="dpUpdateCurrent">'+metadata.version+'</strong>') ||
      metadata.fingerprint !== fingerprint()) throw Error('Release metadata is stale; run prepare-release.cjs after updating cache URLs.');
} else {
  if (!args.length || args.length > 20 || args.some(note => !note.trim() || note.length > 500)) throw Error('Supply 1–20 concise release notes.');
  const version = new Date().toISOString().replace(/[-:]/g,'').replace('T','.').replace('Z','');
  const html = read('index.html').replace(/(<meta name="dp-build" content=")[^"]+(")/,(_,a,b)=>a+version+b)
    .replace(/(id="dpUpdateCurrent">)[^<]+(<\/strong>)/,(_,a,b)=>a+version+b);
  if (!html.includes('<meta name="dp-build" content="'+version+'">')) throw Error('Missing build meta element');
  fs.writeFileSync(file('index.html'),html);
  fs.writeFileSync(file('release.json'),JSON.stringify({version,notes:args,fingerprint:fingerprint()},null,2)+'\n');
  console.log('Prepared release '+version);
}
