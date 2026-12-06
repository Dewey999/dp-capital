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
    return {data:{state:s,report:cycle.value,research:research.value}};
  }
  if(method==='GET'&&path==='/versions')return {data:{versions:await options(bucket,(await active(bucket)).value)}};
  if(method==='POST'&&['/publish','/rollback'].includes(path))return {data:{state:await change(bucket,backup,body,path.slice(1),contract)}};
  return {code:404};
}
module.exports={route};
