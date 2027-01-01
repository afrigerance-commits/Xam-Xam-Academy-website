import {getUser,verifyRequestOrigin} from '@netlify/identity';
import {getStore} from '@netlify/blobs';
import {randomUUID} from 'node:crypto';

const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(error,status=400)=>reply({error},status);
const idPattern=/^[a-z0-9-]{8,64}$/i;
async function daily(path,body){
  const response=await fetch('https://api.daily.co/v1/'+path,{
    method:'POST',headers:{Authorization:'Bearer '+process.env.DAILY_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(8000)
  });
  if(!response.ok)throw new Error('daily');
  return response.json();
}
export default function handler(req){return handle(req,{getUser,getStore,daily})}
export async function handle(req,{getUser,getStore,daily}){
  if(req.method!=='POST')return fail('Méthode invalide',405);
  try{verifyRequestOrigin(req)}catch{return fail('Origine refusée',403)}
  if(!req.headers.get('content-type')?.startsWith('application/json'))return fail('JSON requis',415);
  const user=await getUser();
  if(!user?.id)return fail('Connecte-toi pour accéder à tes cours.',401);
  try{
    const raw=await req.text();
    if(raw.length>12000)return fail('Formulaire trop long');
    const input=JSON.parse(raw),teacher=user.roles?.includes('professeur')===true;
    const ready=Boolean(process.env.DAILY_API_KEY);
    const store=getStore({name:'xam-live',consistency:'strong'});
    const key='planning-'+new URL(req.url).hostname;
    const state=await store.getWithMetadata(key,{type:'json'});
    const now=Math.floor(Date.now()/1000);
    const sessions=(state?.data||[]).filter(s=>s.end>now);
    const save=async()=>{
      const result=await store.setJSON(key,sessions,state?{onlyIfMatch:state.etag}:{onlyIfNew:true});
      return result.modified?reply({ok:true}):fail('Planning modifié. Actualise la page.',409);
    };
    const owner=s=>teacher&&s.host===user.id;
    const allowed=s=>owner(s)||s.students.includes(user.id);
    if(input.action==='list'){
      return reply({teacher,ready,id:user.id,sessions:sessions.filter(allowed).map(s=>({
        id:s.id,title:s.title,start:s.start,end:s.end,open:!!s.url,owner:owner(s),
        ...(owner(s)?{count:s.students.length}:{})
      }))});
    }
    if(input.action==='create'){
      if(!teacher)return fail('Accès professeur uniquement',403);
      const {start,minutes,students,title}=input;
      if(!Number.isSafeInteger(start)||start<now-300||start>now+86400*90||
         ![30,60,90,120].includes(minutes)||typeof title!=='string'||!title.trim()||title.length>100||
         !Array.isArray(students)||students.length<1||students.length>60||
         !students.every(x=>typeof x==='string'&&idPattern.test(x)))return fail('Vérifie les dates, le titre et les identifiants des élèves.');
      const end=start+minutes*60;
      if(sessions.length>=100||sessions.some(s=>owner(s)&&start<s.end&&end>s.start))return fail('Planning complet ou créneau déjà occupé.');
      sessions.push({id:randomUUID(),host:user.id,title:title.trim(),start,end,students:[...new Set(students)]});
      return await save();
    }
    const s=sessions.find(x=>x.id===input.id&&allowed(x));
    if(!s)return fail('Séance indisponible',404);
    if(input.action==='cancel'&&owner(s)&&!s.url){
      sessions.splice(sessions.indexOf(s),1);return await save();
    }
    if(input.action!=='join')return fail('Action refusée',403);
    if(!ready)return fail('La visioconférence n’est pas encore activée.',503);
    if(now<s.start-600)return fail('La salle ouvre dix minutes avant le cours.',409);
    if(!s.url){
      if(!owner(s))return fail('Le professeur n’a pas encore ouvert la salle.',409);
      const room=await daily('rooms',{privacy:'private',properties:{
        exp:s.end,eject_at_room_exp:true,enable_knocking:false,start_video_off:true,
        start_audio_off:true,enable_chat:true,enable_screenshare:true,enable_prejoin_ui:true
      }});
      if(room.privacy!=='private'||!room.url||!room.name)throw new Error('room');
      s.url=room.url;s.name=room.name;
      const written=await save();if(!written.ok)return written;
    }
    const {token}=await daily('meeting-tokens',{properties:{
      room_name:s.name,is_owner:owner(s),exp:s.end,eject_at_token_exp:true,
      user_name:owner(s)?'Professeur':'Élève '+(s.students.indexOf(user.id)+1),
      enable_screenshare:owner(s)
    }});
    if(!token)throw new Error('token');
    return reply({url:s.url,token});
  }catch{return fail('Service momentanément indisponible. Réessaie dans un instant.',503)}
}