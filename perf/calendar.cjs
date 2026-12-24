const assert=require('node:assert/strict'),path=require('node:path');
const cal=dir=>require(path.resolve(dir,'assets/js/exchange-calendar.js'));
const old=cal(process.argv[2]),next=cal(path.resolve(__dirname,'..'));
const start=Date.parse('2023-01-01T00:00Z'), day=86400000;
let checks=0;
for(let i=-1;i<=2193;i++){
 const t=start+i*day,s=new Date(t).toISOString().slice(0,10),h=old.hours(s);
 assert.deepEqual(next.hours(s),h);
 for(const now of h?[h.open-1,h.open,h.close-1,h.close,h.close+1,h.close-1]:[t,t+day-1]){
  assert.deepEqual(next.state(now),old.state(now));
  for(const n of [i%17===0?61:3,1]){
   const a=old.expectedCompleted(now,n),b=next.expectedCompleted(now,n);
   assert.deepEqual(b,a);checks++;
   if(b)b[0]='mutated';
   assert.deepEqual(next.expectedCompleted(now,n),a);
  }
 }
}
for(const n of [0,NaN,1,61,210,750,751])for(const t of [NaN,Infinity,-1,0,Date.parse('2026-12-24T18:00Z'),Date.parse('2026-12-24T17:59Z')]){
 assert.deepEqual(next.expectedCompleted(t,n),old.expectedCompleted(t,n));
}
console.log('matched windows',checks);
const t=Date.parse('2026-12-14T15:00Z');
for(const [label,v] of [['base',old],['candidate',next]]){
 for(const n of [1,61,210,750]){
  const a=[];v.expectedCompleted(t,n);
  for(let i=0;i<300;i++){const b=performance.now();assert.equal(v.expectedCompleted(t+i,n).length,n);a.push(performance.now()-b)}
  a.sort((a,b)=>a-b);console.log(label,n,'ms',a[149],a[284],a[296]);
 }
}
