'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {strikeCandidates}=require('../../v9-engine-refactor');

function select(atr,offsets,move){
 const zones=sign=>offsets.map(offset=>{
  const price=100+sign*offset;
  return {low:price,high:price,kind:'confirmed',evidence:{match:'matched'}};
 });
 return strikeCandidates({matched:true,spot:100,quote:{},quality:{status:'Good'},
  inputs:{dte:move?7:null},quantitative:{expectedMove:move},
  technical:{metrics:{atr},rankedLevels:{support:zones(-1),resistance:zones(1)}}});
}

test('half-move disclosure excludes exact boundaries and includes closer estimates',()=>{
 for(const side of ['put','call']){
  const rows=select(.2,[.08],.2)[side];
  const boundary=rows.find(x=>x?.kind==='confirmed');
  assert.equal(boundary.price,side==='put'?99.9:100.1);
  assert.equal(boundary.insideHalfMove,undefined);
  assert.equal(rows[2].insideHalfMove,true);
 }
});

test('undated midpoint accepts exact minimum spacing but rejects a cent less',()=>{
 for(const side of ['put','call']){
  const middle=select(1,[.85,1.05])[side][1];
  assert.equal(middle?.kind,'estimated');
  assert.equal(middle.price,side==='put'?98.9:101.1);
  assert.equal(select(1,[.85,1.04])[side][1],null);
 }
});
