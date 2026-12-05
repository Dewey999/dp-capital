"""Generation-bound reads and immutable objects shared by scheduled tasks."""
import json
from google.api_core.exceptions import NotFound, PreconditionFailed

def packed(value):
    return json.dumps(value,sort_keys=True,separators=(",",":"),allow_nan=False).encode()

def load(bucket,key,default=None):
    blob=bucket.get_blob(key)
    return default if blob is None else json.loads(blob.download_as_bytes(if_generation_match=blob.generation))

def generation(bucket,key):
    blob=bucket.get_blob(key)
    if blob is None:return None,0
    return json.loads(blob.download_as_bytes(if_generation_match=blob.generation)),int(blob.generation)

def write(bucket,key,value,gen=None):
    bucket.blob(key).upload_from_string(packed(value),content_type="application/json",if_generation_match=gen)

def once(bucket,key,value):
    try:write(bucket,key,value,0)
    except PreconditionFailed:return load(bucket,key)
    return value

def mirror(backup,key,value):
    saved=load(backup,key)
    if saved is None:saved=once(backup,key,value)
    if saved!=value:raise RuntimeError("Recovery copy mismatch: "+key)

def archive(bucket,backup,key,value):
    actual=once(bucket,key,value)
    mirror(backup,key,actual)
    return actual

def erase(bucket,key):
    try:bucket.blob(key).delete()
    except NotFound:pass
