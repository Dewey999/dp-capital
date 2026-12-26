"""Run with python3 collect.py in an already authorized Google Cloud Shell."""
import datetime as dt, json, os, subprocess, urllib.request as req, urllib.parse as url
import hashlib, collections, re
os.umask(0o077)
now=dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
P='tracker-807d7'
p='projects/'+P
a=p+'/locations/-'
token=subprocess.check_output(['gcloud','auth','print-access-token'],stderr=subprocess.DEVNULL).decode().strip()
out=open('dp-audit-'+now.strftime('%Y%m%dT%H%M%SZ')+'.jsonl','x')
def emit(k,v):
    print(json.dumps([k,v],separators=(',',':')),file=out,flush=True)
emit('asOf',now.isoformat())
def read(host,path,key='',fields='',**params):
    rows=[]
    try:
        if fields: params['fields']=('nextPageToken,'+key+'('+fields+')' if key else fields)
        while True:
            u='https://'+host+'.googleapis.com/'+path+'?'+url.urlencode(params)
            request=req.Request(u,headers={'Authorization':'Bearer '+token,'x-goog-user-project':P})
            with req.urlopen(request,timeout=45) as r: data=json.load(r)
            if not key:return [data]
            if key=='@regions':
                rows.append({'items':data.get('items',{})})
                data[key]=[]
            rows.extend(data.get(key,[]))
            for f in ('unreachable','unreachableLocations'):
                if data.get(f):emit('partial',[host,path,data[f]])
            if not data.get('nextPageToken'):break
            params['pageToken']=data['nextPageToken']
    except Exception as err:
        emit('gap',[host,path,key,getattr(err,'code',type(err).__name__)])
    return rows
def inventory(host,path,key,fields,**kw):
    rows=read(host,path,key,fields,**kw)
    emit(host+'/'+path,rows)
    return rows
def digest(s):return hashlib.sha256(s.encode()).hexdigest()[:16]
# Project IAM getIamPolicy requires a read-only POST. Use gcloud without prompts.
try:
    policy=json.loads(subprocess.check_output(['gcloud','projects','get-iam-policy',P,'--format=json','--quiet'],stderr=subprocess.DEVNULL))
    for b in policy['bindings']:
        emit('projectRole',[b['role'],'condition' in b,[m if m.startswith('all') else digest(m) for m in b['members']]])
except Exception:emit('gap','project IAM')
for x in read('iam','v1/'+p+'/serviceAccounts','accounts'):
    emit('identity',[digest('serviceAccount:'+x['email']),x.get('disabled',False)])
inventory('cloudasset','v1/'+p+':searchAllResources','results','name,assetType,location,state,createTime,updateTime')
inventory('serviceusage','v1/'+p+'/services','services','name,state',filter='state:ENABLED')
inventory('cloudbilling','v1/'+p+'/billingInfo','','billingEnabled')
for v in ('v1','v2'):
    for f in read('cloudfunctions',v+'/'+a+'/functions','functions'):
        c=f.get('serviceConfig',f)
        emit(v+'Function',[f['name'],f.get('environment'),f.get('state',f.get('status')),c.get('service'),c.get('revision'),c.get('minInstanceCount',c.get('minInstances')),list(c.get('environmentVariables',{})),[s.get('secret') for s in c.get('secretEnvironmentVariables',[])],f.get('eventTrigger',{}).get('eventType')])
regions=read('run','v1/'+p+'/locations','locations')
if not regions:regions=[{'name':p+'/locations/us-central1'}]
for region in regions:
  for kind in ('services','jobs'):
    for x in read('run','v2/'+(p+'/locations/'+region['name'].split('/')[-1])+'/'+kind,kind):
        t=x['template']
        c=t.get('template',t)
        emit(kind,[x['name'],x.get('scaling'),t.get('scaling'),x.get('trafficStatuses'),x.get('latestCreatedExecution'),digest('serviceAccount:'+c.get('serviceAccount','')),[(s.get('resources'),[e['name'] for e in s.get('env',[])],[e.get('valueSource',{}).get('secretKeyRef',{}).get('secret') for e in s.get('env',[]) if 'valueSource' in e]) for s in c.get('containers',[])]])
        if kind=='services':
            inventory('run','v2/'+x['name']+'/revisions','revisions','name,createTime,scaling,containers(image,resources)')
        else:inventory('run','v2/'+x['name']+'/executions','executions','name,startTime,completionTime,succeededCount,failedCount')
for host,v,k,fields in [('cloudscheduler','v1','jobs','name,state,schedule,timeZone,lastAttemptTime,scheduleTime,pubsubTarget(topicName)'),('cloudtasks','v2','queues','name,state,rateLimits'),('cloudbuild','v1','builds','id,status,createTime,finishTime,images,buildTriggerId'),('cloudbuild','v1','triggers','id,name,disabled')]:
    for loc in ([{'name':p+'/locations/'+i['name'].split('/')[-1]} for i in regions] if host=='cloudbuild' else read(host,v+'/'+p+'/locations','locations')):
        path=v+'/'+loc['name']+'/'+k
        if host=='cloudscheduler':
            for j in read(host,path,k):
                target=j.get('httpTarget',{})
                emit('schedule',[{i:j.get(i) for i in fields.split(',') if i in j},url.urlsplit(target.get('uri','')).hostname,j.get('pubsubTarget',{}).get('topicName'),j.get('status',{}).get('code')])
        else:inventory(host,path,k,fields)
inventory('cloudbuild','v1/'+p+'/builds','builds','id,status,createTime,finishTime,images,buildTriggerId')
for loc in read('artifactregistry','v1/'+p+'/locations','locations'):
    path='v1/'+p+'/locations/'+loc['name'].split('/')[-1]+'/repositories'
    for i in read('artifactregistry',path,'repositories'):
        emit('repository',[i['name'],i.get('format'),i.get('sizeBytes')])
        if i.get('format')=='DOCKER':
            for d in read('artifactregistry','v1/'+i['name']+'/dockerImages','dockerImages'):
                emit('image',[d['name'],d.get('imageSizeBytes'),d.get('uploadTime'),len(d.get('tags',[]))])
for j in read('cloudscheduler','v1/'+p+'/locations/us-central1/jobs','jobs'):
    emit('target',[j['name'],url.urlsplit(j.get('httpTarget',{}).get('uri','')).path.split('/')[-1]])
for x in inventory('storage','storage/v1/b','items','name,location,storageClass,versioning,retentionPolicy,softDeletePolicy',project=P):
    # Object names never leave memory. Count generations by storage class and age.
    if os.getenv('LIST_OBJECTS')!='yes':
        emit('gap','object listing skipped')
        continue
    groups=collections.defaultdict(lambda:[0,0])
    for o in read('storage','storage/v1/b/'+x['name']+'/o','items','size,timeCreated,storageClass,timeDeleted',versions='true'):
        g=groups[(o['storageClass'],o['timeCreated'][:7],'timeDeleted' in o)]
        g[0]+=1
        g[1]+=int(o['size'])
    emit('objects',[x['name'],[list(k)+v for k,v in groups.items()]])
for x in inventory('secretmanager','v1/'+p+'/secrets','secrets','name,createTime'):
    inventory('secretmanager','v1/'+x['name']+'/versions','versions','name,state,createTime')
for h,path,k,f in [
('firebasedatabase','v1beta/'+a+'/instances','instances','name,state,type'),
('firestore','v1/'+p+'/databases','databases','name,locationId,type,deleteProtectionState'),
('identitytoolkit','admin/v2/'+p+'/config','','signIn(email(enabled),anonymous(enabled),phoneNumber(enabled))'),
('pubsub','v1/'+p+'/topics','topics','name'),
('pubsub','v1/'+p+'/subscriptions','subscriptions','name,topic,state,expirationPolicy'),
('eventarc','v1/'+a+'/triggers','triggers','name,destination(cloudRun(service,region),cloudFunction,workflow),transport(pubsub(topic,subscription))'),
('logging','v2/'+a+'/buckets','buckets','name,retentionDays,locked'),
('logging','v2/'+p+'/sinks','sinks','name,disabled'),
('monitoring','v3/'+p+'/alertPolicies','alertPolicies','name,enabled'),
('monitoring','v3/'+p+'/uptimeCheckConfigs','uptimeCheckConfigs','name,period')]:
    inventory(h,path,k,f)
for k in 'instances disks addresses forwardingRules routers subnetworks'.split():
    for group in read('compute','compute/v1/'+p+'/aggregated/'+k,'@regions'):
        for region,items in group.get('items',{}).items():
            for x in items.get(k,[]):emit(k,[region,x['name'],x.get('status'),x.get('sizeGb')])
for k in 'networks firewalls addresses snapshots'.split():
    inventory('compute','compute/v1/'+p+'/global/'+k,'items','name,creationTimestamp')
for metric in ['run.googleapis.com/request_count','run.googleapis.com/container/billable_instance_time','run.googleapis.com/job/completed_execution_count','cloudfunctions.googleapis.com/function/execution_count','pubsub.googleapis.com/topic/send_message_operation_count','firestore.googleapis.com/document/read_count','logging.googleapis.com/byte_count','run.googleapis.com/container/cpu/allocation_time','run.googleapis.com/container/memory/allocation_time','run.googleapis.com/container/network/sent_bytes_count']:
    totals=collections.defaultdict(lambda:[0]*3)
    for series in read('monitoring','v3/'+p+'/timeSeries','timeSeries',filter='metric.type="'+metric+'"',**{'interval.startTime':(now-dt.timedelta(days=90)).isoformat(),'interval.endTime':now.isoformat(),'aggregation.alignmentPeriod':'3600s','aggregation.perSeriesAligner':'ALIGN_SUM'}):
        labels=series['resource']['labels']
        name=tuple(labels.get(i) for i in ('location','region','service_name','revision_name','function_name','job_name','job_id','topic_id','database_id'))
        for point in series.get('points',[]):
            age=now-dt.datetime.fromisoformat(point['interval']['endTime'].replace('Z','+00:00'))
            for i,d in enumerate((7,30,90)):
                if age<dt.timedelta(days=d):totals[name][i]+=float(next(iter(point['value'].values())))
    emit(metric,[[k,v] for k,v in totals.items()])
# Only request timestamps and resource labels. No log bodies, URLs or identities.
for kind,field in [('cloud_scheduler_job','job_id'),('cloud_run_job','job_name'),('cloud_run_revision','service_name'),('cloud_function','function_name')]:
    start=(now-dt.timedelta(days=90)).isoformat()
    body={'resourceNames':[p],'filter':f'resource.type="{kind}" AND timestamp>="{start}"','orderBy':'timestamp desc','pageSize':1000}
    counts=collections.Counter()
    try:
        endpoint='https://logging.googleapis.com/v2/entries:list?fields=nextPageToken,entries(timestamp,resource(labels))'
        request=req.Request(endpoint,json.dumps(body).encode(),{'Authorization':'Bearer '+token,'Content-Type':'application/json'})
        with req.urlopen(request,timeout=45) as r:data=json.load(r)
        for row in data.get('entries',[]):
            counts[row['resource']['labels'].get(field,'unknown')]+=1
        emit('latestLogSample',[kind,dict(counts),bool(data.get('nextPageToken'))])
    except Exception as err:emit('gap',[kind,getattr(err,'code',type(err).__name__)])
out.close()
print(out.name)
