(()=>{
 let editingId=null;
 const files=()=>[...$('submissionHtmlFile').files,...$('submissionFolder').files];
 function selectedCover(){return $('submissionCover').files?.[0]||null;}
 function setEmail(){if(session?.user?.email&&!$('submissionEmail').value)$('submissionEmail').value=session.user.email;}
 $('submitGameOpen').addEventListener('click',()=>{editingId=null;setEmail();loadMine();});
 $('submissionCover').addEventListener('change',()=>{$('submissionCoverName').textContent=selectedCover()?.name||'Choose a PNG, JPG, or WebP screenshot or cover image (up to 5 MB).';});
 $('mySubmissionsRefresh').onclick=loadMine;
 document.querySelector('.nav[data-view="submit"]')?.addEventListener('click',loadMine);
 function sourceMode(value){const radio=document.querySelector('input[name="submissionSource"][value="'+value+'"]');if(radio){radio.checked=true;radio.dispatchEvent(new Event('change'));}}
 async function uploadCover(file,token){
  if(!file)throw Error('Choose a cover image or screenshot.');
  if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Cover image must be PNG, JPG, or WebP.');
  if(file.size>5*1024*1024)throw Error('Cover image must be 5 MB or smaller.');
  const path='submissions/'+session.user.id+'/'+crypto.randomUUID()+'/'+encodeURIComponent(file.name);
  const response=await fetch(CLOUD.url.replace(/\/$/,'')+'/storage/v1/object/pixelvault-review/'+path,{method:'POST',headers:{apikey:CLOUD.anonKey,Authorization:'Bearer '+token,'Content-Type':file.type,'x-upsert':'false'},body:file});
  if(!response.ok)throw Error('Could not upload the private cover image.');
  return {path,type:file.type,name:file.name,cover:true,entry:false};
 }
 $('gameSubmission').onsubmit=async e=>{
  e.preventDefault();const button=$('gameSubmission').querySelector('button[type="submit"]');button.disabled=true;
  try{
   if(!session?.access_token)throw Error('Sign in before submitting a game.');
   const email=$('submissionEmail').value.trim();if(!email)throw Error('Enter an email so the developer can send you review updates.');
   const cover=selectedCover();if(!cover)throw Error('Add a game cover image or screenshot.');
   const source=document.querySelector('input[name="submissionSource"]:checked').value;
   let gameUrl=source==='link'?$('submissionUrl').value.trim():null;
   if(source==='files'&&!files().length)throw Error('Choose your HTML game or game folder.');
   $('submissionStatus').textContent='Uploading files privately for review…';
   let manifest=source==='files'?await uploadGameFiles(files(),session.access_token):[];
   manifest.push(await uploadCover(cover,session.access_token));
   const data={title:$('submissionTitle').value.trim(),game_url:gameUrl,description:$('submissionDescription').value.trim(),submitter_email:email,submitter_user_id:session.user.id,source,review_files:manifest,cover_url:null,status:'pending'};
   $('submissionStatus').textContent=editingId?'Sending your update for review…':'Sending for review…';
   if(editingId)await request('/rest/v1/pixelvault_game_submissions?id=eq.'+encodeURIComponent(editingId),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(data)},session.access_token);
   else await request('/rest/v1/pixelvault_game_submissions',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify(data)},session.access_token);
   editingId=null;$('gameSubmission').reset();showSubmissionFiles();updateSubmissionSource();$('submissionCoverName').textContent='Choose a PNG, JPG, or WebP screenshot or cover image (up to 5 MB).';$('submissionStatus').textContent='Submitted. Your game is private and waiting for developer review.';await loadMine();
  }catch(err){$('submissionStatus').textContent=err.message.includes('relation')||err.message.includes('schema cache')?'Game submissions are not enabled yet. The developer needs to apply the updated submission setup SQL.':err.message;}
  finally{button.disabled=false;}
 };
 async function loadMine(){
  const list=$('mySubmissionsList');if(!list)return;list.replaceChildren();
  if(!session?.access_token){const msg=document.createElement('div');msg.className='empty';msg.textContent='Sign in to view and update your submissions.';list.append(msg);return;}
  try{
   await ensureSession();const rows=await request('/rest/v1/pixelvault_game_submissions?select=id,title,game_url,description,source,status,created_at,cover_url&submitter_user_id=eq.'+encodeURIComponent(session.user.id)+'&order=created_at.desc&limit=100',{},session.access_token);
   if(!rows.length){const msg=document.createElement('div');msg.className='empty';msg.textContent='You have not submitted a game yet.';list.append(msg);return;}
   for(const item of rows){const row=document.createElement('div');row.className='admin-row';const info=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('small'),desc=document.createElement('small');title.textContent=item.title+' · '+item.status;detail.textContent=new Date(item.created_at).toLocaleString()+(item.game_url?' · playable link':' · uploaded game files');desc.textContent=item.description;info.append(title,detail,desc);if(item.cover_url){const image=document.createElement('img');image.src=item.cover_url;image.alt=item.title+' game cover';image.loading='lazy';image.style.cssText='display:block;width:min(230px,100%);aspect-ratio:16/9;object-fit:cover;border-radius:10px;margin-top:8px';info.append(image);}const update=document.createElement('button');update.className='ghost';update.type='button';update.textContent='Update your game';update.onclick=()=>{editingId=item.id;$('submissionTitle').value=item.title;$('submissionDescription').value=item.description;$('submissionUrl').value=item.game_url||'';$('submissionEmail').value=session.user.email||$('submissionEmail').value;sourceMode(item.source);$('submissionCover').value='';$('submissionCoverName').textContent='Choose the updated cover image (required).';$('submissionStatus').textContent='Choose the revised game and cover, then send it for review.';$('submitGame').showModal();};row.append(info,update);list.append(row);}
  }catch(error){const msg=document.createElement('div');msg.className='empty';msg.textContent='Could not load your submissions: '+error.message;list.append(msg);}
 }
 window.pixelvaultLoadMySubmissions=loadMine;
})();
