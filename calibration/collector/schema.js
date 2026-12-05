'use strict';
const tiers = ['Immediate','Intermediate','Intermediate 2','Major structural','Nearby'];
const kinds = ['confirmed','tentative','candidate','retested','dynamic','research'];
const types = ['traditional','role-reversal','dynamic-reference','nearby-swing','research'];
const positive = v => Number.isFinite(v) && v > 0 && v < 1e9;

function zones(value, limit) {
  // RTDB omits empty arrays. Only explicitly allowed fields leave the account.
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > limit) throw Error('Invalid zones');
  return value.map(z => {
    if (!z || !['support','resistance'].includes(z.side) || !positive(z.low) ||
        !positive(z.high) || z.high < z.low || !tiers.includes(z.tier)) throw Error('Invalid zone');
    return {side:z.side, low:z.low, high:z.high, tier:z.tier,
      kind:kinds.includes(z.kind)?z.kind:'other', type:types.includes(z.type)?z.type:'other'};
  });
}

const {normalize}=require('./policies');
function observation(raw, receivedAt) {
  if (!raw || !/^[A-Z][A-Z0-9.-]{0,14}$/.test(raw.ticker) || typeof raw.ticker !== 'string' ||
      !['iex','sip'].includes(raw.feed) || !(normalize(raw.policy)||(/^sr1-[0-3]{11}$/.test(raw.policy)&&normalize(raw.calculation)?.id===raw.policy)) ||
      !Number.isSafeInteger(raw.capturedAt) || raw.capturedAt>receivedAt+300000 || raw.capturedAt<946684800000 && receivedAt>946684800000 ||
      !((raw.spot==null && raw.atr==null && !raw.ranked?.length && !raw.alternative?.length) ||
        (positive(raw.spot) && positive(raw.atr) && raw.atr<raw.spot)) ||
      (raw.dte!=null && (!Number.isInteger(raw.dte)||raw.dte<1||raw.dte>90))) throw Error('Invalid observation');
  return {schema:1, policy:raw.policy, challenger:'confirmed-retest-v1', ticker:raw.ticker,
    feed:raw.feed, timeframe:'daily', dte:raw.dte??null, spot:raw.spot??null, atr:raw.atr??null,
    capturedAt:raw.capturedAt, receivedAt, ranked:zones(raw.ranked,8), nearby:zones(raw.nearby,16),
    alternative:zones(raw.alternative,2), research:zones(raw.research,16)};
}
module.exports={observation,zones};
