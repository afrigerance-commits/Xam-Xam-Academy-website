const $=id=>document.getElementById(id);
let stream,frame,busy=false;
const message=t=>{$('message').textContent=t};
async function api(action,params={}){
  const r=await fetch('/.netlify/functions/live',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...params})});
  const data=await r.json();
  if(!r.ok)throw new Error(data.error||'Service indisponible.');
  return data;
}
async function run(task){
  if(busy)return;
  busy=true;
  message('Chargement…');
  try{await task();message('')}
  catch(e){message(e instanceof SyntaxError||e instanceof TypeError?'Vérifie ta connexion et réessaie.':e.message)}
  finally{busy=false}
}
function stop(){
  stream?.getTracks().forEach(t=>t.stop());stream=null;
  $('preview').srcObject=null;$('preview').hidden=true;
  $('test').textContent='Tester mon matériel';$('device').textContent='';
}
$('test').onclick=async()=>{
  if(stream)return stop();
  $('test').disabled=true;
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:true,video:true});
    $('preview').muted=true;$('preview').srcObject=stream;$('preview').hidden=false;
    $('test').textContent='Arrêter le test';$('device').textContent='Micro et caméra accessibles.';
  }catch{$('device').textContent='Vérifie les autorisations du micro et de la caméra. Tu peux aussi rejoindre en écoute seule.'}
  finally{$('test').disabled=false}
};
async function close(){
  const previous=frame;frame=null;
  $('call').hidden=true;$('lobby').hidden=false;
  if(previous)await previous.destroy();
}
window.addEventListener('pagehide',()=>{stop();close()});
$('exit').onclick=()=>run(close);
async function join(id){
  stop();
  const {default:Daily}=await import('@daily-co/daily-js');
  const {url,token}=await api('join',{id});
  $('call').hidden=false;$('lobby').hidden=true;
  try{
    frame=Daily.createFrame($('screen'),{showLeaveButton:true,showFullscreenButton:true,iframeStyle:{width:'100%',height:'100%',border:'0'}});
    frame.on('left-meeting',()=>close());
    await frame.join({url,token,startVideoOff:true,startAudioOff:true});
  }catch{await close();throw new Error('Connexion vidéo interrompue. Actualise la liste et réessaie.')}
}
function button(parent,text,fn){
  const btn=document.createElement('button');btn.textContent=text;btn.onclick=()=>run(fn);parent.append(btn);return btn;
}
async function refresh(){
  $('sessions').replaceChildren();
  $('planner').hidden=$('planning').hidden=true;
  $('signin').hidden=false;
  const data=await api('list');
  $('signin').hidden=true;$('refresh').hidden=$('planning').hidden=false;
  $('planner').hidden=!data.teacher;
  $('role').textContent=data.teacher?'Espace professeur':'Espace élève';
  $('headline').textContent=data.sessions.length?'Ton planning':'Aucune séance prévue';
  $('intro').textContent=(data.teacher?'Programme une séance avec les identifiants fournis par tes élèves.':'Communique cet identifiant en privé à ton professeur pour être inscrit : '+data.id+'.')+(data.ready?'':' La vidéo attend son activation.');
  for(const s of data.sessions.sort((a,b)=>a.start-b.start)){
    const item=document.createElement('li'),title=document.createElement('h3'),time=document.createElement('p'),box=document.createElement('div');
    title.textContent=s.title;
    const format={timeZone:'Africa/Dakar',timeStyle:'short'};
    time.textContent=new Date(s.start*1000).toLocaleString('fr-FR',{...format,dateStyle:'medium'})+' – '+new Date(s.end*1000).toLocaleString('fr-FR',format)+(s.owner?' · '+s.count+' inscrit(s)':'');
    box.append(title,time);item.append(box);
    const early=Date.now()/1000<s.start-600;
    const btn=button(item,early?'Ouverture 10 min avant':s.open?'Rejoindre':s.owner?'Ouvrir la salle':'En attente du professeur',()=>join(s.id));
    btn.disabled=!data.ready||early||(!s.owner&&!s.open);
    if(s.owner&&!s.open)button(item,'Annuler',async()=>{if(confirm('Annuler cette séance ?')){await api('cancel',{id:s.id});await refresh()}});
    $('sessions').append(item);
  }
}
$('schedule').onsubmit=e=>{
  e.preventDefault();
  run(async()=>{
    await api('create',{title:$('topic').value,start:Date.parse($('date').value+'Z')/1000,minutes:Number($('duration').value),students:$('ids').value.trim().split(/[\s,;]+/)});
    $('schedule').reset();$('planner').open=false;await refresh();
  });
};
$('refresh').onclick=()=>run(refresh);
run(refresh);