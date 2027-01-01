import {getSettings,getUser,login,signup,logout,handleAuthCallback,requestPasswordRecovery,updateUser} from '@netlify/identity';
export async function init(){
 const $=id=>document.getElementById(id);
 const settings=await getSettings();
 if(typeof settings.disableSignup!=='boolean')return;
 const box=$('account'),form=$('sign'),mail=$('mail'),pass=$('pass'),note=$('authNote');
 const callback=await handleAuthCallback();
 let reset=callback?.type==='recovery';
 async function show(){
   const user=await getUser();
   $('accountLabel').textContent=reset?'Choisir un nouveau mot de passe':user?'Mon compte · '+user.email:'Connexion élève';
   form.hidden=!!user&&!reset;
   $('leave').hidden=!user;
   $('mailField').hidden=mail.disabled=reset;
   $('forgot').hidden=reset;
   $('join').hidden=reset||settings.disableSignup;
   pass.autocomplete=reset?'new-password':'current-password';
   $('enter').textContent=reset?'Enregistrer':'Se connecter';
   box.hidden=false;
   $('waiting').hidden=true;if(reset||callback||location.hash==='#account')box.open=true;
 }
 async function run(action){
   if(box.getAttribute('aria-busy')==='true')return;
   box.setAttribute('aria-busy','true');note.textContent='Veuillez patienter…';
   try{const message=await action();pass.value='';await show();note.textContent=message}
   catch{note.textContent='Opération impossible. Vérifie ton adresse e-mail, ton mot de passe et ta connexion.'}
   finally{box.removeAttribute('aria-busy')}
 }
 form.onsubmit=e=>{
   e.preventDefault();
   run(async()=>{
     if(reset){if(pass.value.length<10)return 'Utilise au moins 10 caractères.';
       await updateUser({password:pass.value});reset=false;return 'Mot de passe enregistré.'}
     await login(mail.value.trim(),pass.value);return 'Connexion réussie.';
   });
 };
 $('join').onclick=()=>{
   if(!form.reportValidity())return;
   if(pass.value.length<10){note.textContent='Utilise au moins 10 caractères.';return}
   run(async()=>{await signup(mail.value.trim(),pass.value);return settings.autoconfirm?'Compte créé.':'Consulte ta messagerie pour confirmer ton inscription.'});
 };
 $('forgot').onclick=()=>{
   if(mail.reportValidity())run(async()=>{await requestPasswordRecovery(mail.value.trim());return 'Si le compte existe, consulte ta messagerie.'});
 };
 $('leave').onclick=()=>run(async()=>{await logout();reset=false;form.reset();return 'Déconnexion réussie.'});
 await show();
}