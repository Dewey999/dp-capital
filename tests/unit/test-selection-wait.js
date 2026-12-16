'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {getEventListeners}=require('node:events');
const source=require('./read-dashboard.cjs')();
const start=source.indexOf('async function waitForSelectionQuotes(');
const end=source.indexOf('async function retrieveMarket(',start);
assert.ok(start>=0 && end>start);
const wait=new Function(source.slice(start,end)+';return waitForSelectionQuotes;')();

test('a new ticker releases its predecessor without aborting shared watchlist quotes',async()=>{
  let complete;
  const refresh=new Promise(resolve=>{complete=resolve;});
  const old=new AbortController(),next=new AbortController();
  const first=wait(refresh,old.signal);
  let delivered=false;
  const second=wait(refresh,next.signal).then(()=>{delivered=true;});
  old.abort();
  await first;
  assert.equal(delivered,false);
  assert.equal(getEventListeners(old.signal,'abort').length,0);
  complete();
  await second;
  assert.equal(delivered,true);
  assert.equal(getEventListeners(next.signal,'abort').length,0);
});

test('failed refresh releases listener and an already superseded selection cannot wait',async()=>{
  const controller=new AbortController();
  await assert.rejects(wait(Promise.reject(Error('offline')),controller.signal),/offline/);
  assert.equal(getEventListeners(controller.signal,'abort').length,0);
  controller.abort();
  await assert.rejects(wait(Promise.resolve(),controller.signal),/Selection changed/);
});
