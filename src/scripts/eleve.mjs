import {loadProgress,chapterProgress,STORAGE_KEY} from '../lib/quizzes/progress.mjs';
const root=document.querySelector('[data-student]');
const $=id=>root.querySelector('#'+id);
const catalog=JSON.parse(root.dataset.chapters);
const key='xx-study-v1';
let prefs={};
try { prefs=JSON.parse(localStorage.getItem(key)||'{}')||{}; } catch {}
let saved=new Set(Array.isArray(prefs.saved)?prefs.saved:[]);
let view='all',limit=8;
const storageWarning=()=>{$('storage').textContent='Stockage indisponible. Les modifications risquent d’être perdues à la fermeture.'};
function remember(){
  try{localStorage.setItem(key,JSON.stringify({level:$('level').value,subject:$('subject').value,target:$('target').value,saved:[...saved]}))}
  catch{storageWarning()}
}
function select(id,value,fallback){
  $(id).value=value;
  if(!$(id).value) $(id).value=fallback;
}
function subjects(){
  const items=catalog.filter(q=>q.level===$('level').value);
  $('subject').replaceChildren(new Option('Toutes les matières',''),...[...new Set(items.map(q=>q.subject))].sort().map(s=>new Option(s,s)));
}
select('level',prefs.level,'3e');
select('target',prefs.target,'3');
subjects();
select('subject',prefs.subject,'');
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function el(tag,text,cls){
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
function link(text,url){const a=el('a',text);a.href=url;return a}
function render(){
  const {data,available}=loadProgress();
  if(!available)storageWarning();
  const rows=catalog.filter(q=>q.level===$('level').value&&(!$('subject').value||q.subject===$('subject').value)).map(q=>{
    const p=chapterProgress(data,q.id);
    return {...q,...p,review:!!p.latest&&p.due<=Date.now()};
  });
  const due=rows.filter(r=>r.review).sort((a,b)=>a.due-b.due);
  const next=due[0]||rows.find(r=>!r.latest&&saved.has(r.id))||rows.find(r=>!r.latest)||[...rows].sort((a,b)=>a.score-b.score)[0];
  if(!next)return;
  $('reason').textContent=(next.review?'À revoir':next.latest?'À consolider':'À découvrir')+' · '+next.subject;
  $('next').textContent=next.title;
  $('detail').textContent=next.latest?'Dernier score : '+next.score+' % · Meilleur score comparable : '+next.best+' %':'Fais le quiz pour repérer les notions à travailler.';
  $('start').href=next.href;
  $('lesson').href=next.lesson||'/ressources/';
  $('lesson').textContent=next.lesson?'Lire le cours':'Voir les cours';
  const monday=new Date();
  monday.setHours(0,0,0,0);
  monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
  const done=rows.flatMap(r=>r.attempts).filter(a=>a.mode!=='retry'&&a.at>=+monday).length;
  const goal=Number($('target').value);
  $('week').textContent=done+' / '+goal+' quiz';
  $('meter').max=goal;$('meter').value=done;
  $('stats').textContent=rows.filter(r=>r.latest).length+' / '+rows.length+' chapitres travaillés · '+due.length+' à revoir';
  const term=norm($('find').value.trim());
  const filtered=rows.filter(q=>(view==='all'||(view==='saved'&&saved.has(q.id))||(view==='due'&&q.review)||(view==='new'&&!q.latest))&&norm(q.title+' '+q.subject).includes(term));
  $('count').textContent=filtered.length?filtered.length+' chapitre'+(filtered.length>1?'s':''):'Aucun chapitre pour cette sélection.';
  $('chapters').replaceChildren();
  for(const q of filtered.slice(0,limit)){
    const item=el('li'), info=el('div'), actions=el('div','','st-actions');
    info.append(el('small',[q.level,q.series,q.subject].filter(Boolean).join(' · ')),el('h3',q.title),el('p',q.latest?q.score+' % · '+(q.review?'À revoir maintenant':'Révision le '+new Date(q.due).toLocaleDateString('fr-FR')):'Pas encore évalué'));
    const fav=el('button',saved.has(q.id)?'★ Favori':'☆ Favori');
    fav.setAttribute('aria-label','Favori · '+q.title);
    fav.setAttribute('aria-pressed',String(saved.has(q.id)));
    fav.onclick=()=>{
      if(saved.has(q.id))saved.delete(q.id);else saved.add(q.id);
      remember();render();
      ($('chapters').querySelector('[data-id="'+q.id+'"]')||$('filters').querySelector('[aria-pressed=true]')).focus({preventScroll:true});
    };
    fav.dataset.id=q.id;
    if(q.lesson)actions.append(link('Cours',q.lesson));
    actions.append(fav,link('Quiz →',q.href));
    item.append(info,actions);$('chapters').append(item);
  }
  $('more').hidden=filtered.length<=limit;
}
for(const id of ['level','target','subject']) $(id).onchange=()=>{
  if(id==='level')subjects();
  limit=8;remember();render();
};
$('find').oninput=()=>{limit=8;render()};
$('more').onclick=()=>{limit+=8;render()};
for(const b of $('filters').querySelectorAll('button'))b.onclick=()=>{
  view=b.dataset.view;limit=8;
  for(const x of $('filters').children)x.setAttribute('aria-pressed',String(x===b));
  render();
};
window.addEventListener('pageshow',render);
window.addEventListener('storage',e=>{if(!e.key||e.key===STORAGE_KEY)render()});
render();
import('./eleve-auth.mjs').then(async m=>{await m.init();if($('account').hidden)throw Error()}).catch(()=>{ $('account').hidden=true;$('waiting').textContent='Connexion indisponible. Les révisions restent accessibles sur cet appareil.' });
