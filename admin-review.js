(()=>{
 let previewUrls=[];
 const dialog=document.createElement('dialog');dialog.id='privateGamePreview';dialog.style.cssText='width:min(1000px,94vw);max-height:92vh;background:#19172b;color:#f0ebff;border:1px solid #594578;border-radius:16px;padding:16px';
 dialog.innerHTML='<div style="display:flex;align-items:center;gap:12px;justify-content:space-between"><h2 id="privatePreviewTitle" style="margin:0">Private game review</h2><button id="privatePreviewClose" class="ghost" type="button">Close</button></div><p id="privatePreviewStatus" class="sub">Loading private game files…</p><div id="privatePreviewFiles" style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0"></div><iframe id="privatePreviewFrame" title="Private game preview" sandbox="allow-scripts allow-forms allow-pointer-lock" style="display:block;width:100%;height:min(65vh,650px);background:#fff;border:1px solid #51426f;border-radius:10px"></iframe>';
 document.body.append(dialog);
 function clearPreview(){previewUrls.forEach(url=>URL.revokeObjectURL(url));previewUrls=[];$('privatePreviewFrame').srcdoc='';}
 $('privatePreviewClose').onclick=()=>dialog.close();dialog.addEventListener('close',clearPreview);
 function pathKey(path){return path.split('/').slice(3).join('/').replace(/\\/g,'/');}
 function resolveAsset(from,ref){try{if(/^(?:data:|https?:|blob:|#|\/\/)/i.test(ref))return ref;const resolved=new URL(ref,'https://pv.local/'+from).pathname.slice(1);return assetMap.get(decodeURIComponent(resolved))||ref;}catch{return ref;}}
 let assetMap=new Map();
 async function previewSubmission(item){
  clearPreview();$('privatePreviewTitle').textContent='Review: '+item.title;$('privatePreviewStatus').textContent='Fetching private files…';$('privatePreviewFiles').replaceChildren();dialog.showModal();
  try{
   const manifest=item.review_files||[],gameFiles=manifest.filter(f=>!f.cover);if(!gameFiles.length)throw Error('No uploaded game files are attached.');const downloaded=await Promise.all(manifest.map(async file=>{const encoded=file.path.split('/').map(encodeURIComponent).join('/');const response=await fetch(CLOUD.url.replace(/\/$/,'')+'/storage/v1/object/pixelvault-review/'+encoded,{headers:{apikey:CLOUD.anonKey,Authorization:'Bearer '+session.access_token}});if(!response.ok)throw Error('Could not read '+file.name+' ('+response.status+').');return {file,blob:await response.blob(),key:pathKey(file.path)};}));
   assetMap=new Map();for(const itemFile of downloaded){const url=URL.createObjectURL(itemFile.blob);previewUrls.push(url);assetMap.set(itemFile.key,url);const link=document.createElement('a');link.href=url;link.download=itemFile.file.name;link.textContent='Download '+itemFile.file.name;link.className='ghost';link.style.cssText='display:inline-block;padding:8px 10px;border:1px solid #584476;border-radius:8px;color:#e4d9ff;text-decoration:none';$('privatePreviewFiles').append(link);}
   const entry=downloaded.find(x=>x.file.entry)||downloaded.find(x=>/\.html?$/i.test(x.file.name));if(!entry)throw Error('The uploaded folder has no HTML entry file.');
   let html=await entry.blob.text();const entryPath=entry.key;
   html=html.replace(/\b(src|href|poster|data)=(['"])(.*?)\2/gi,(all,attr,quote,value)=>attr+'='+quote+resolveAsset(entryPath,value)+quote);
   html=html.replace(/url\((['"]?)([^)'\"]+)\1\)/gi,(all,q,value)=>'url('+q+resolveAsset(entryPath,value.trim())+q+')');
   $('privatePreviewFrame').srcdoc=html;$('privatePreviewStatus').textContent='Private preview. Files remain hidden from other players until you approve the submission.';
  }catch(error){$('privatePreviewStatus').textContent='Preview failed: '+error.message;}
 }
 async function publishReviewFiles(item,token){
  const manifest=item.review_files||[];if(!manifest.length)throw Error('No private files were saved for this submission.');let entryUrl='',coverUrl='';
  for(const file of manifest){const encoded=file.path.split('/').map(encodeURIComponent).join('/'),response=await fetch(CLOUD.url.replace(/\/$/,'')+'/storage/v1/object/pixelvault-review/'+encoded,{headers:{apikey:CLOUD.anonKey,Authorization:'Bearer '+token}});if(!response.ok)throw Error('Could not read private file '+file.name+'.');const body=await response.blob(),relative=pathKey(file.path),target='community/'+item.id+'/'+relative,object=target.split('/').map(encodeURIComponent).join('/');const upload=await fetch(CLOUD.url.replace(/\/$/,'')+'/storage/v1/object/pixelvault-games/'+object,{method:'POST',headers:{apikey:CLOUD.anonKey,Authorization:'Bearer '+token,'Content-Type':file.type||'application/octet-stream','x-upsert':'true'},body});if(!upload.ok)throw Error('Could not publish '+file.name+'. Check the storage setup.');const publicUrl=CLOUD.url.replace(/\/$/,'')+'/storage/v1/object/public/pixelvault-games/'+object;if(file.cover)coverUrl=publicUrl;if(file.entry)entryUrl=publicUrl;}
  if(!entryUrl&&item.source==='files')throw Error('The upload does not include an HTML entry file.');return {gameUrl:entryUrl||item.game_url,coverUrl};
 }
 async function notifySubmitter(id,token){try{const r=await fetch(CLOUD.url.replace(/\/$/,'')+'/functions/v1/submission-notify',{method:'POST',headers:{apikey:CLOUD.anonKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({submission_id:id})});if(!r.ok){const data=await r.json().catch(()=>({}));throw Error(data.error||'Email sender is not configured.');}return true;}catch(e){status('Decision saved. Email notification setup is still needed ('+e.message+').');return false;}}
 loadSubmissions=async function(){
  const list=$('submissionRows');list.replaceChildren();$('submissionsPanel').hidden=false;
  try{
   if(!await refreshSession()||!await authorized(session))throw Error('Access denied');
   const rows=await request('/rest/v1/pixelvault_game_submissions?select=id,title,game_url,description,review_files,source,submitter_email,status,created_at,cover_url&order=created_at.desc&limit=100',{},session.access_token);
   if(!rows.length){const empty=document.createElement('div');empty.className='empty';empty.textContent='No game submissions yet.';list.append(empty);return;}
   for(const item of rows){
    const row=document.createElement('div');row.className='admin-row';const info=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('small'),desc=document.createElement('small');title.textContent=item.title+' · '+item.status;detail.textContent=new Date(item.created_at).toLocaleString()+(item.submitter_email?' · '+item.submitter_email:' · email missing');desc.textContent=item.description;info.append(title,detail,desc);
    if(item.cover_url){const img=document.createElement('img');img.src=item.cover_url;img.alt=item.title+' submitted cover';img.style.cssText='width:min(240px,100%);aspect-ratio:16/9;object-fit:cover;border-radius:9px;margin-top:8px';info.append(img);}else{const cover=item.review_files?.find(f=>f.cover);if(cover){const note=document.createElement('small');note.textContent='Cover image included in private review files.';info.append(note);}}
    if(item.game_url){const a=document.createElement('a');a.href=item.game_url;a.target='_blank';a.rel='noopener';a.textContent='Open playable game link';a.style.display='block';info.append(a);}
    if(item.source==='files'){const preview=document.createElement('button');preview.className='ghost';preview.textContent='Preview and inspect uploaded files';preview.onclick=()=>previewSubmission(item);info.append(preview);}
    row.append(info);
    if(item.status==='pending')for(const next of ['approved','rejected']){const button=document.createElement('button');button.className='ghost';button.textContent=next==='approved'?'Approve and publish':'Reject';button.onclick=async()=>{button.disabled=true;try{if(!await refreshSession()||!await authorized(session))throw Error('Access denied');let update={status:next};if(next==='approved'){if(item.source==='files'){const published=await publishReviewFiles(item,session.access_token);update={...update,status:'approved',game_url:published.gameUrl,cover_url:published.coverUrl};}else if(item.review_files?.some(f=>f.cover)){const published=await publishReviewFiles(item,session.access_token);update.cover_url=published.coverUrl;}}
      await request('/rest/v1/pixelvault_game_submissions?id=eq.'+encodeURIComponent(item.id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(update)},session.access_token);await loadSubmissions();const emailed=await notifySubmitter(item.id,session.access_token);if(emailed)status(next==='approved'?'Approved and published. Submitter was emailed.':'Rejected. Submitter was emailed.');}catch(error){status(error.message);button.disabled=false;}};row.append(button);}
    list.append(row);
   }
  }catch(error){status(error.message);if(error.message==='Access denied'){store(null);showLogin();}}
 };
 $('submissionRefresh').onclick=loadSubmissions;
})();
