function matchTokens(value){return new Set(String(value||'').toLowerCase().split(/[,;/|]+/).map(s=>s.trim()).filter(Boolean));}
function matchProfile(me,peer){
 const a=matchTokens(me?.genres),b=matchTokens(peer.genres),shared=[...a].filter(x=>b.has(x));
 const reasons=[];let score=0;
 if(shared.length){score+=Math.round(50*shared.length/Math.max(a.size,b.size));reasons.push('Shared genres: '+shared.join(', '));}
 const city=String(me?.city||'').trim().toLowerCase();
 if(city&&city===String(peer.city||'').trim().toLowerCase()){score+=20;reasons.push('Same city');}
 const wants=matchTokens(me?.looking),roles=matchTokens(peer.role);
 if([...wants].some(x=>roles.has(x))){score+=15;reasons.push('Matches your requested role');}
 const theirs=matchTokens(peer.looking),mine=matchTokens(me?.role);
 if([...theirs].some(x=>mine.has(x))){score+=15;reasons.push('Your role matches their request');}
 return {score,reasons};
}
let discoverySort='name',cityFilter='',genreFilter='';
function resetDiscoveryPreferences(){discoverySort='name';cityFilter='';genreFilter='';}
function rankDiscovery(profiles,me){
 return profiles.filter(p=>(!cityFilter||String(p.city).toLowerCase().includes(cityFilter.toLowerCase()))&&(!genreFilter||String(p.genres).toLowerCase().includes(genreFilter.toLowerCase())))
 .map(p=>({...p,match:matchProfile(me,p)})).sort((a,b)=>(discoverySort==='match'?b.match.score-a.match.score:0)||a.name.localeCompare(b.name)||String(a.id).localeCompare(String(b.id)));
}
async function blockMember(id,button){
 if(!confirm('Block this member? New direct messages between you will be prevented.'))return;
 await recruitmentAction(button,()=>musicalityClient.from('member_blocks').insert({blocked_id:id}));
}
async function reportMember(id,button){
 const reason=prompt('Report reason: harassment, spam, impersonation, copyright, or other');
 if(!['harassment','spam','impersonation','copyright','other'].includes(reason))return;
 const details=prompt('Optional details (maximum 2000 characters)');if(details===null)return;
 const userId=currentUser.id;button.disabled=true;
 try{const {error}=await musicalityClient.from('member_reports').insert({reported_id:id,reason,details:details.slice(0,2000)});if(error)throw error;if(currentUser?.id===userId)toast('Report submitted.');}
 catch{if(currentUser?.id===userId)toast('Report could not be submitted.');}finally{button.disabled=false;}
}
async function loadSafety(){
 const {data,error}=await musicalityClient.from('member_blocks').select('blocked_id');if(error)throw error;
 return ()=>{main.innerHTML=heading('Community <em>safety.</em>','Manage blocked accounts.')+data.map(b=>'<p>Blocked member · '+esc(b.blocked_id)+' <button class="side-link" data-unblock="'+esc(b.blocked_id)+'">Unblock</button></p>').join('')+(data.length?'':'<p class="empty">No blocked accounts.</p>');
 main.querySelectorAll('[data-unblock]').forEach(b=>b.onclick=()=>recruitmentAction(b,()=>musicalityClient.from('member_blocks').delete().eq('blocked_id',b.dataset.unblock)));};
}

async function loadModeration(){
 const check=await musicalityClient.rpc('musicality_is_moderator');
 if(check.error||!check.data)return ()=>{main.innerHTML=heading('Moderation','Access restricted to authorized moderators.');};
 const {data,error}=await musicalityClient.from('member_reports').select('id,reported_id,reason,details,status,created_at').order('id',{ascending:false}).limit(100);
 if(error)throw error;
 return ()=>{main.innerHTML=heading('Moderation <em>queue.</em>','Review confidential reports.')+data.map(r=>'<article class="opp"><h2>'+esc(r.reason)+'</h2><p>'+esc(r.reported_id)+' · '+esc(r.status)+'</p><p class="user-copy">'+esc(r.details)+'</p>'+(r.status==='pending'?'<button class="side-link" data-review="'+r.id+'" data-decision="resolved">Resolve</button><button class="side-link" data-review="'+r.id+'" data-decision="dismissed">Dismiss</button>':'')+'</article>').join('');
 main.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>recruitmentAction(b,()=>musicalityClient.rpc('musicality_review_report',{report_id:Number(b.dataset.review),decision:b.dataset.decision})));};
}
