import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../netlify/functions/live.mjs';
test('Planning privé, rôles et contrôle de la salle',async()=>{
  const prof={id:'prof-test',roles:['professeur']},student={id:'eleve-001'},other={id:'eleve-002'};
  let data,tokenProps;
  const getStore=()=>({
    getWithMetadata:async()=>data?{data:structuredClone(data),etag:'x'}:null,
    setJSON:async(k,v)=>{data=structuredClone(v);return {modified:true}}
  });
  const daily=async(path,body)=>{
    if(path==='rooms'){
      assert.equal(body.privacy,'private');
      return {name:'demo',url:'https://example.invalid/demo',privacy:'private'};
    }
    tokenProps=body.properties;return {token:'exemple'};
  };
  const call=async(user,action,info={},origin='https://example.org')=>handle(new Request('https://example.org/api',{
    method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({action,...info})
  }),{getUser:async()=>user,getStore,daily});
  const start=Math.floor(Date.now()/1000);
  const lesson={start,minutes:120,title:'Mécanique',students:[student.id]};
  assert.equal((await call(null,'list')).status,401);
  assert.equal((await call(prof,'create',lesson,'https://external.invalid')).status,403);
  assert.equal((await call(student,'create',lesson)).status,403);
  assert.equal((await call(prof,'create',lesson)).status,200);
  assert.equal((await call(prof,'create',lesson)).status,400);
  const id=data[0].id;
  assert.deepEqual((await (await call(other,'list')).json()).sessions,[]);
  assert.equal((await call(other,'join',{id})).status,404);
  assert.equal((await call(student,'cancel',{id})).status,403);
  delete process.env.DAILY_API_KEY;
  assert.equal((await call(prof,'join',{id})).status,503);
  process.env.DAILY_API_KEY='test-only';
  assert.equal((await call(student,'join',{id})).status,409);
  assert.equal((await call(prof,'join',{id})).status,200);
  assert.equal(tokenProps.is_owner,true);
  assert.equal((await call(student,'join',{id,is_owner:true})).status,200);
  assert.equal(tokenProps.is_owner,false);
  assert.equal(tokenProps.room_name,'demo');
  assert.equal(tokenProps.exp,start+7200);
  assert.equal((await call(prof,'create',{...lesson,start:start+9000})).status,200);
  const later={id:data[1].id};
  assert.equal((await call(prof,'join',later)).status,409);
  assert.equal((await call(prof,'cancel',later)).status,200);
  assert.equal(data.length,1);
});