const audioTypes=['audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/mp4'];
function musicLink(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['open.spotify.com','www.youtube.com','youtu.be'].includes(u.hostname)?u.href:null;}catch{return null;}
}
function validAudio(file){return file&&audioTypes.includes(file.type)&&file.size>0&&file.size<=20971520;}
let portfolioOwner=null;
function stopPortfolioAudio(){document.querySelectorAll('audio[data-track-player]').forEach(a=>{a.pause();a.removeAttribute('src');a.load();});}
async function loadMusic(){
 const userId=currentUser.id;
 let q=musicalityClient.from('tracks').select('id,owner_id,title,genre,credits,object_path,external_url,visible,profiles(name)').order('created_at',{ascending:false}).limit(100);
 if(portfolioOwner)q=q.eq('owner_id',portfolioOwner);
 const {data,error}=await q;if(error)throw error;
 return ()=>{
 main.innerHTML=heading('Your sound. <em>Your music.</em>','Original recordings and links from the Musicality community.')+
 '<button class="side-link" id="all-music">All portfolios</button>'+
 '<form class="edit" id="track-form"><label>Title<input class="edit-input" name="title" required maxlength="120"></label><label>Genre<input class="edit-input" name="genre" maxlength="120"></label><label>Credits<input class="edit-input" name="credits" maxlength="500"></label><label>Original audio (20 MiB maximum)<input type="file" name="file" accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4"></label><label>Or Spotify / YouTube link<input class="edit-input" name="link" type="url" maxlength="1000"></label><label><input type="checkbox" name="rights" required> I have permission to share this recording or link.</label><label><input type="checkbox" name="visible"> Share with signed-in members when my profile is discoverable</label><button class="primary">Add track ↗</button></form>'+
 '<div class="opps">'+data.map(t=>'<article class="opp"><h2>'+esc(t.title)+'</h2><p>'+esc(t.profiles?.name||'Musicality member')+' · '+esc(t.genre)+'</p><p class="user-copy">'+esc(t.credits)+'</p>'+
 (t.object_path?'<button class="primary" data-play-track="'+t.id+'">Play recording</button><audio data-track-player="'+t.id+'" controls preload="none" hidden></audio>':musicLink(t.external_url)?'<a href="'+esc(musicLink(t.external_url))+'" target="_blank" rel="noopener noreferrer">Open on music platform ↗</a>':'')+
 (t.owner_id===userId?'<p>'+ (t.visible?'Shared':'Private')+'</p><button class="side-link" data-visibility="'+t.id+'">'+(t.visible?'Make private':'Share')+'</button><button class="side-link" data-delete-track="'+t.id+'">Delete track</button>':'')+'</article>').join('')+'</div>';
 document.getElementById('all-music').onclick=()=>{portfolioOwner=null;render();};
 document.getElementById('track-form').onsubmit=uploadTrack;
 main.querySelectorAll('[data-play-track]').forEach(b=>b.onclick=async()=>{
  const t=data.find(t=>t.id===b.dataset.playTrack),version=pageVersion;b.disabled=true;
  try{const r=await musicalityClient.storage.from('musicality-audio').createSignedUrl(t.object_path,300);if(r.error)throw r.error;if(version!==pageVersion||currentUser?.id!==userId)return;
   stopAudio();stopPortfolioAudio();const player=main.querySelector('[data-track-player="'+t.id+'"]');player.hidden=false;player.src=r.data.signedUrl;await player.play();
  }catch{if(version===pageVersion)toast('Recording could not play.');}finally{b.disabled=false;}
 });
 main.querySelectorAll('[data-visibility]').forEach(b=>b.onclick=()=>{const t=data.find(t=>t.id===b.dataset.visibility);recruitmentAction(b,()=>musicalityClient.from('tracks').update({visible:!t.visible}).eq('id',t.id));});
 main.querySelectorAll('[data-delete-track]').forEach(b=>b.onclick=()=>{const t=data.find(t=>t.id===b.dataset.deleteTrack);if(!confirm('Delete this track permanently?'))return;recruitmentAction(b,async()=>{if(t.object_path){const r=await musicalityClient.storage.from('musicality-audio').remove([t.object_path]);if(r.error)return r;}return musicalityClient.from('tracks').delete().eq('id',t.id);});});
 };
}
async function uploadTrack(e){
 e.preventDefault();if(!requireProfile())return;
 const form=e.currentTarget,v=new FormData(form),file=v.get('file'),link=v.get('link').trim(),hasFile=file.size>0;
 if(hasFile===Boolean(link)||!v.get('rights')||(hasFile&&!validAudio(file))||(!hasFile&&!musicLink(link))){toast('Choose one valid audio file or supported link and confirm permission.');return;}
 const userId=currentUser.id,id=crypto.randomUUID(),version=pageVersion,button=form.querySelector('button');
 if(button.disabled)return;button.disabled=true;
 const path=hasFile?userId+'/'+id:null;
 let uploaded=false;
 try{
  if(hasFile){const r=await musicalityClient.storage.from('musicality-audio').upload(path,file,{contentType:file.type,upsert:false});if(r.error)throw r.error;uploaded=true;}
  if(currentUser?.id!==userId)throw new Error('Account changed');
  const r=await musicalityClient.from('tracks').insert({id,title:v.get('title').trim(),genre:v.get('genre').trim(),credits:v.get('credits').trim(),object_path:path,external_url:hasFile?null:musicLink(link),visible:Boolean(v.get('visible'))});
  if(r.error)throw r.error;uploaded=false;
  if(version===pageVersion&&currentUser?.id===userId)render();
 }catch{if(uploaded&&currentUser?.id===userId)await musicalityClient.storage.from('musicality-audio').remove([path]);if(version===pageVersion)toast('Track could not be saved.');}
 finally{button.disabled=false;}
}
