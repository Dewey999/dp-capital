'use strict';
const {read,active,change,options}=require('./registry');
async function route({bucket,backup,owner,method,path,query={},body,contract}){
  if(path==='/performance'||path==='/performance/record')return require('./performance-service').routePerformance({bucket,owner,method,path,body});
  if(method==='GET'&&path==='/policy'){
    const {value}=await active(bucket);
    return {data:{policy:value.policy.id,calculation:value.policy,revision:value.revision,protocol:2}};
  }
  if(!owner)return {code:403};
  if(method==='GET'&&path==='/observations'){
    const cursor=query.cursor;
    if(cursor&&(typeof cursor!=='string'||cursor.length>2048))return {code:400};
    const [files,next]=await bucket.getFiles({prefix:'observations/',maxResults:25,autoPaginate:false,pageToken:cursor||undefined});
    const rows=await Promise.all(files.map(async f=>({run:(await read(bucket,f.name)).value,
      score:(await read(bucket,f.name.replace(/^observations\//,'scores/daily-v1/'))).value})));
    return {data:{rows,cursor:next?.pageToken||null}};
  }
  if(method==='GET'&&path==='/summary'){
    const {value:s}=await active(bucket);
    const [cycle,research]=await Promise.all([read(bucket,'cycles/'+s.revision+'/status.json'),read(bucket,'owner/research.json')]);
    // Preserve the immutable v1 verdict and evidence; never expose it as eligible for a new release.
    const report=cycle.value?.status==='Ready for Approval'?{...cycle.value,status:'Keep Collecting',
      reason:'Publication paused pending an independently validated, order-invariant release protocol.',
      checks:{...cycle.value.checks,releaseReview:{pass:false,label:'Order-invariant release validation required'}}}:cycle.value;
    return {data:{state:s,report,research:research.value}};
  }
  if(method==='GET'&&path==='/versions')return {data:{versions:await options(bucket,(await active(bucket)).value)}};
  // Fail closed on new publications until the versioned trial is independently validated.
  // Rollback and the active calculation policy remain available.
  if(method==='POST'&&path==='/publish')return {code:409,data:{error:'Publication paused pending order-invariant validation'}};
  if(method==='POST'&&path==='/rollback')return {data:{state:await change(bucket,backup,body,'rollback',contract)}};
  return {code:404};
}
module.exports={route};
