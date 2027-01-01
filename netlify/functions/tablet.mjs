import {getStore} from '@netlify/blobs';
import {getUser,verifyRequestOrigin} from '@netlify/identity';
import {randomUUID} from 'node:crypto';
const reply=(data={},status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
export default async function handler(req){
 if(req.method!=='POST')return reply({},405);
 try{verifyRequestOrigin(req)}catch{return reply({},403)}
 try{
 const raw=await req.text();if(raw.length>18000)return reply({},413);
 const {action,key,sdp}=JSON.parse(raw);
 const db=getStore({name:'xam-tablet',consistency:'strong'});
 const valid=typeof sdp==='string'&&sdp.startsWith('v=0')&&sdp.length<16000;
 if(action==='new'){
  const user=await getUser();if(!user?.roles?.includes('professeur')||!valid)return reply({},403);
  const key=randomUUID(),owner=randomUUID(),until=Date.now()+120000;
  await db.setJSON(key,{sdp,owner,until});await db.setJSON(owner,{until,key});
  return reply({key,owner})
 }
 if(typeof key!=='string'||!/^[-a-f0-9]{36}$/.test(key))return reply({},400);
 const entry=await db.getWithMetadata(key,{type:'json'});
 if(!entry||entry.data.until<Date.now()){if(entry)await db.delete(key);return reply({},404)}
 const d=entry.data;
 if(action==='get'&&d.owner)return reply({sdp:d.sdp});
 if(action==='answer'&&valid&&d.owner){
   const lock=await db.setJSON(key,{until:d.until},{onlyIfMatch:entry.etag});
   if(!lock.modified)return reply({},409);
   await db.setJSON(d.owner,{key,until:d.until,sdp});return reply()
 }
 if(action==='read'&&d.key){
   if(d.sdp)await Promise.all([db.delete(d.key),db.delete(key)]);
   return reply({sdp:d.sdp})
 }
 return reply({},403)
 }catch{return reply({},400)}
}