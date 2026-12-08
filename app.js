const main = document.getElementById('main');
const composeDialog = document.getElementById('compose');
const messageInput = document.getElementById('message');
const sendButton = document.getElementById('send');
const categories = ['Individuals', 'Bands', 'Organizations'];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);
let page = 'discover';
let pageVersion = 0;
let directory = [];
let listings = [];
let conversations = new Map();
let messageRows = [];
let hasOlder = false;
let readEnabled = false;
let realtimeChannel = null;
let selected = null;
let target = null;
let filter = 'All';
let query = '';
let saved = [];
let savedPending = new Set();
let savedRemote = false;
let toastTimer;

function heading(title, description) {
  return `<div class="intro"><div><h1>${title}</h1><p>${description}</p></div></div>`;
}

function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.display = 'none'; }, 3200);
}

function resetWorkspace() {
  pageVersion++;
  if(typeof resetDiscoveryPreferences==='function') resetDiscoveryPreferences();
  if(typeof portfolioOwner!=='undefined') portfolioOwner=null;
  if(typeof stopPortfolioAudio==='function') stopPortfolioAudio();
  if (typeof activeProject !== 'undefined') activeProject=null;
  page = 'discover';
  directory = [];
  listings = [];
  conversations = new Map();
  messageRows = []; hasOlder = false; readEnabled = false;
  const count = document.getElementById('count'); if (count) count.textContent = '';
  if (realtimeChannel) { musicalityClient.removeChannel(realtimeChannel); realtimeChannel = null; }
  selected = null;
  target = null;
  filter = 'All';
  query = '';
  saved = currentUser ? readAccountList('saved') : [];
  savedPending = new Set();
  savedRemote = false;
  messageInput.value = '';
  clearTimeout(toastTimer);
  document.getElementById('toast').style.display = 'none';
  composeDialog.close();
}

function requireProfile() {
  if (currentProfile) return true;
  toast('Save your profile to continue.');
  page = 'profile';
  render();
  return false;
}

async function render() {
  const version = ++pageVersion;
  if(typeof stopPortfolioAudio==='function') stopPortfolioAudio();
  document.querySelectorAll('nav button').forEach(b => {
    b.classList.toggle('active', b.dataset.page === page);
    if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  });
  if (!currentUser) {
    main.replaceChildren();
    return;
  }
  if (page === 'profile') {
    renderAccountProfile();
    return;
  }

  main.innerHTML = '<p class="empty" role="status">Loading…</p>';
  try {
    const actions = { discover: loadDiscovery, explore: loadOpportunities, messages: loadMessages, projects: loadProjects, music: loadMusic, safety: loadSafety, moderation: loadModeration };
    const draw = await actions[page]();
    if (version === pageVersion) draw();
  } catch {
    if (version === pageVersion) {
      main.innerHTML = '<div class="empty">Could not load this page. <button class="primary" id="retry">Try again</button></div>';
      document.getElementById('retry').onclick = render;
    }
  }
}

async function loadDiscovery() {
  const userId = currentUser.id, version = pageVersion;
  const bookmarks = await musicalityClient.from('saved_profiles').select('profile_id').eq('owner_id', userId);
  if (version !== pageVersion || currentUser?.id !== userId) return () => {};
  if(bookmarks.error && !['42P01','PGRST205'].includes(bookmarks.error.code)) throw bookmarks.error;
  savedRemote = !bookmarks.error;
  if (savedRemote) saved = bookmarks.data.map(row => row.profile_id);
  const { data, error } = await musicalityClient.from('profiles')
    .select('id,name,role,city,genres,looking,prompt,kind')
    .eq('discoverable', true).neq('id', currentUser.id).order('name').order('id');
  if (error) throw error;
  return () => {
    directory = data;
    main.innerHTML = heading('Find your sound.<br><em>Find your people.</em>', 'Discover musicians, bands, and studios looking for collaborators.') +
      `<div class="filters">${['All', ...categories, 'Saved'].map(value =>
        `<button class="chip ${value === filter ? 'active' : ''}" data-filter="${value}">${value}</button>`
      ).join('')}<input aria-label="Search creatives" class="search" id="search" placeholder="Name, genre, city" value="${esc(query)}"></div><div class="filters"><label>Sort <select id="discovery-sort"><option value="name">Name</option><option value="match">Compatibility</option></select></label><input id="city-filter" class="search" aria-label="Filter city" placeholder="City" value="${esc(cityFilter)}"><input id="genre-filter" class="search" aria-label="Filter genre" placeholder="Genre" value="${esc(genreFilter)}"></div><section id="feed"></section>`;
    document.getElementById('search').oninput = event => { query = event.target.value; drawDirectory(); };
    const sort=document.getElementById('discovery-sort');sort.value=discoverySort;sort.onchange=()=>{discoverySort=sort.value;drawDirectory();};
    for(const [id,set] of [['city-filter',v=>cityFilter=v],['genre-filter',v=>genreFilter=v]])document.getElementById(id).oninput=e=>{set(e.target.value);drawDirectory();};
    drawDirectory();
  };
}

function drawDirectory() {
  const term = query.trim().toLowerCase();
  const profiles = rankDiscovery(directory.filter(profile =>
    (filter === 'All' || filter === profile.kind || (filter === 'Saved' && saved.includes(profile.id))) &&
    [profile.name, profile.role, profile.genres, profile.city,profile.looking].join(' ').toLowerCase().includes(term)
  ),currentProfile);
  document.getElementById('feed').innerHTML = profiles.map(profile => {
    const isSaved = saved.includes(profile.id);
    return `<article class="profile-card live-card"><div class="card-body">
      <div class="name-row"><div><small class="eyebrow">${esc(profile.kind)}</small><h2>${esc(profile.name)}</h2>
      <p>${[profile.role, profile.city].filter(Boolean).map(esc).join(' · ')}</p></div>
      <button class="save ${isSaved ? 'saved' : ''}" aria-label="Save ${esc(profile.name)}" aria-pressed="${isSaved}" data-save="${profile.id}">${isSaved ? '♥' : '♡'}</button></div>
      <div class="tags">${profile.genres.split(',').map(genre => genre.trim()).filter(Boolean).map(genre => `<span>${esc(genre)}</span>`).join('')}</div>
      ${currentProfile ? `<p class="hint">Match score ${profile.match.score}/100 · ${esc(profile.match.reasons.join(" · ")||"No matching preferences yet")}</p>` : ""}
      ${profile.prompt ? `<p class="quote">${esc(profile.prompt)}</p>` : ''}
      <div class="looking"><div><small>LOOKING FOR</small><b>${esc(profile.looking || 'Collaborators')}</b></div>
      <button class="side-link" data-portfolio="${profile.id}">Music</button><button class="primary" data-message="${profile.id}">Message ↗</button></div>
    <div class="filters"><button class="side-link" data-block="${profile.id}">Block</button><button class="side-link" data-report="${profile.id}">Report</button></div></div></article>`;
  }).join('') || '<p class="empty">No matching profiles. Try another search or filter.</p>';
}

async function loadOpportunities() {
  const userId=currentUser.id;
  let result=await musicalityClient.from('opportunities').select('id,owner_id,title,description,compensation,status,role_needed,profiles(name)').order('id',{ascending:false});
  const structured=!result.error;
  if(result.error?.code==='42703'||result.error?.code==='PGRST204') result=await musicalityClient.from('opportunities').select('id,owner_id,title,description,profiles(name)').order('id',{ascending:false});
  if(result.error) throw result.error;
  let applications=[];
  if(structured){
    const a=await musicalityClient.from('applications').select('id,opportunity_id,applicant_id,note,status').order('id',{ascending:false});
    if(a.error) throw a.error;
    applications=a.data;
  }
  return ()=>{
    listings=result.data;
    main.innerHTML=heading('Open <em>opportunities.</em>','Find a project or recruit collaborators.')+
      (currentProfile?.discoverable ? '<form class="edit" id="new-listing"><label for="listing-title">Title</label><input class="edit-input" id="listing-title" name="title" maxlength="120" required><label for="listing-description">Description</label><textarea id="listing-description" name="description" maxlength="2000" required></textarea>'+
      (structured?'<label>Role needed<input class="edit-input" name="role_needed" maxlength="120"></label><label>Compensation<select class="edit-input" name="compensation"><option value="unspecified">To be discussed</option><option value="paid">Paid</option><option value="unpaid">Unpaid</option></select></label>':'')+
      '<button class="primary">Publish opportunity ↗</button></form>':'<p class="hint">Make your profile discoverable to publish opportunities.</p>')+
      '<div class="opps">'+listings.map(item=>{
        const own=item.owner_id===userId;
        const related=applications.filter(a=>a.opportunity_id===item.id);
        const mine=related.find(a=>a.applicant_id===userId);
        return '<article class="opp"><small class="eyebrow">'+esc(item.profiles?.name)+'</small><h2>'+esc(item.title)+'</h2><p class="user-copy">'+esc(item.description)+'</p>'+
          (structured?'<p class="hint">'+esc([item.role_needed,item.compensation,item.status].filter(Boolean).join(' · '))+'</p>':'')+
          (own?(structured?'<form class="edit" data-edit-listing="'+item.id+'"><label>Title<input class="edit-input" name="title" maxlength="120" required value="'+esc(item.title)+'"></label><label>Description<textarea name="description" maxlength="2000" required>'+esc(item.description)+'</textarea></label><button class="side-link">Save edits</button></form><button class="side-link" data-listing-status="'+item.id+'" data-status="'+(item.status==='open'?'closed':'open')+'">'+(item.status==='open'?'Close listing':'Reopen listing')+'</button>':'<button class="side-link" data-remove="'+item.id+'">Remove opportunity</button>'):
          '<button class="primary" data-reply="'+item.id+'">Message ↗</button>')+
          (structured&&own?related.map(a=>'<div class="bubble"><p class="user-copy">'+esc(a.note)+'</p><small>'+esc(a.status)+'</small>'+ (a.status==='pending'&&item.status==='open'?decisionButton(a.id,'accepted')+decisionButton(a.id,'declined'):'')+'</div>').join(''):
          structured&&mine?'<p>Application: '+esc(mine.status)+'</p>'+(mine.status==='pending'?decisionButton(mine.id,'withdrawn'):''):
          structured&&item.status==='open'?'<form class="edit" data-apply="'+item.id+'"><label>Application note<textarea name="note" maxlength="2000" required></textarea></label><button class="primary">Apply ↗</button></form>':'')+'</article>';
      }).join('')+'</div>'+
      (structured?'<h2>My applications</h2>'+applications.filter(a=>a.applicant_id===userId).map(a=>'<p>Opportunity #'+esc(a.opportunity_id)+' · '+esc(a.status)+(a.status==='pending'?decisionButton(a.id,'withdrawn'):'')+'</p>').join(''):'');
    const form=document.getElementById('new-listing'); if(form) form.onsubmit=publishOpportunity;
    main.querySelectorAll('[data-apply]').forEach(form=>form.onsubmit=e=>{e.preventDefault();if(!requireProfile())return;const note=new FormData(form).get('note').trim();if(note) recruitmentAction(form.querySelector('button'),()=>musicalityClient.from('applications').insert({opportunity_id:Number(form.dataset.apply),note}));});
    main.querySelectorAll('[data-edit-listing]').forEach(form=>form.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(form));v.title=v.title.trim();v.description=v.description.trim();if(v.title&&v.description)recruitmentAction(form.querySelector('button'),()=>musicalityClient.from('opportunities').update(v).eq('id',form.dataset.editListing));});
    main.querySelectorAll('[data-listing-status]').forEach(b=>b.onclick=()=>recruitmentAction(b,()=>musicalityClient.from('opportunities').update({status:b.dataset.status}).eq('id',b.dataset.listingStatus)));
    main.querySelectorAll('[data-decision]').forEach(b=>b.onclick=()=>recruitmentAction(b,()=>musicalityClient.rpc('musicality_application_decide',{application_id:Number(b.dataset.application),decision:b.dataset.decision})));
  };
}
function decisionButton(id,decision){return '<button class="side-link" data-application="'+id+'" data-decision="'+decision+'">'+({accepted:'Accept',declined:'Decline',withdrawn:'Withdraw'}[decision])+'</button>';}
async function recruitmentAction(button,action){
 if(button.disabled)return;
 const version=pageVersion,userId=currentUser.id;button.disabled=true;
 try{const {error}=await action();if(error)throw error;if(version===pageVersion&&currentUser?.id===userId)render();}
 catch{if(version===pageVersion&&currentUser?.id===userId)toast('Could not complete this action. Please try again.');}
 finally{button.disabled=false;}
}
async function publishOpportunity(event){
 event.preventDefault();const form=event.currentTarget;const values=Object.fromEntries(new FormData(form));
 for(const key of Object.keys(values))values[key]=values[key].trim();
 if(!values.title||!values.description)return;
 await recruitmentAction(form.querySelector('button'),()=>musicalityClient.from('opportunities').insert(values));
}
async function removeOpportunity(button){
 await recruitmentAction(button,()=>musicalityClient.from('opportunities').delete().eq('id',button.dataset.remove));
}

const messageFields = 'id,sender_id,recipient_id,body,created_at,sender:profiles!messages_sender_id_fkey(name),recipient:profiles!messages_recipient_id_fkey(name)';
async function fetchMessagePage(before) {
  const make = fields => {
    let q = musicalityClient.from('messages').select(fields).order('id',{ascending:false}).limit(200);
    return before == null ? q : q.lt('id',before);
  };
  let result = await make(messageFields+',read_at');
  const enabled = !result.error;
  if (result.error?.code === '42703' || result.error?.code === 'PGRST204') result = await make(messageFields);
  if (result.error) throw result.error;
  return {rows:result.data,enabled};
}
function rebuildThreads(userId) {
  conversations = new Map();
  for (const message of messageRows) {
    const outgoing = message.sender_id === userId;
    const id = outgoing ? message.recipient_id : message.sender_id;
    const name = (outgoing ? message.recipient : message.sender)?.name || 'Musicality member';
    if (!conversations.has(id)) conversations.set(id,{id,name,messages:[]});
    conversations.get(id).messages.push(message);
  }
  if (!conversations.has(selected)) selected = conversations.keys().next().value;
}
async function loadMessages() {
  const userId = currentUser.id;
  const result = await fetchMessagePage();
  return () => {
    messageRows = result.rows; hasOlder = result.rows.length === 200; readEnabled = result.enabled;
    rebuildThreads(userId); drawMessages(); connectMessages(userId);
  };
}
async function loadOlder(button) {
  if (!hasOlder || button.disabled) return;
  const version = pageVersion, userId = currentUser.id;
  button.disabled = true;
  try {
    const result = await fetchMessagePage(messageRows.at(-1).id);
    if (version !== pageVersion || currentUser?.id !== userId) return;
    const ids = new Set(messageRows.map(m=>m.id));
    messageRows.push(...result.rows.filter(m=>!ids.has(m.id)));
    hasOlder = result.rows.length === 200;
    rebuildThreads(userId); drawMessages();
  } catch { if (version === pageVersion) toast('Could not load older messages.'); }
  finally { button.disabled = false; }
}
function connectMessages(userId) {
  if (realtimeChannel || !musicalityClient.channel) return;
  realtimeChannel = musicalityClient.channel('inbox-'+userId)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:'recipient_id=eq.'+userId},()=>{
      if (currentUser?.id !== userId) return;
      const count = document.getElementById('count');
      if (count) count.textContent = '•';
      // Do not overwrite a draft or loaded history on an incoming event.
      toast('New message. Refresh Messages to view it.');
    }).subscribe();
}
async function markThreadRead(thread) {
  if (!readEnabled || !thread) return;
  const userId = currentUser.id, version = pageVersion;
  const incoming = thread.messages.filter(m=>m.recipient_id===userId && !m.read_at);
  if (!incoming.length) return;
  const {error} = await musicalityClient.rpc('musicality_mark_read',{peer:thread.id,through_id:incoming[0].id});
  if (error || version!==pageVersion || currentUser?.id!==userId) return;
  incoming.forEach(m=>m.read_at=new Date().toISOString());
  const count=document.getElementById('count'); if(count) count.textContent=messageRows.some(m=>m.recipient_id===userId && !m.read_at) ? '•' : '';
  const label=document.querySelector('[data-thread="'+thread.id+'"] .unread'); if(label) label.remove();
}

function drawMessages() {
  const active = conversations.get(selected);
  main.innerHTML = heading('Your <em>conversations.</em>', 'Private messages between you and your collaborators.') +
    '<button class="side-link" id="refresh-messages">Refresh messages</button>' +
    (active ? `<div class="message-layout"><div class="threads">${[...conversations.values()].map(thread =>
      `<button class="thread ${thread.id === selected ? 'active' : ''}" data-thread="${thread.id}"><b>${esc(thread.name)}</b>${readEnabled && thread.messages.some(m=>m.recipient_id===currentUser.id && !m.read_at) ? '<span class="unread"> · New</span>' : ''}</button>`
    ).join('')}</div><section class="conversation"><h2>${esc(active.name)}</h2>
      ${active.messages.slice().reverse().map(message => `<div class="bubble user-copy"><small>${message.sender_id === currentUser.id ? 'You' : esc(active.name)}</small><br>${esc(message.body)}</div>`).join('')}
      <form id="reply-form"><label for="followup">Reply</label><textarea id="followup" rows="2" maxlength="2000" required></textarea>
      <button class="primary">Send ↗</button></form><p class="hint">Showing ${messageRows.length} loaded messages across conversations.</p>${hasOlder ? '<button class="side-link" id="older-messages">Load older messages</button>' : ''}</section></div>` :
      '<p class="empty">No conversations yet. <button class="side-link" data-page="discover">Discover creatives →</button></p>');
  document.getElementById('refresh-messages').onclick = render;
  const older = document.getElementById('older-messages');
  if (older) older.onclick = () => loadOlder(older);
  markThreadRead(active).catch(()=>{});
  const form = document.getElementById('reply-form');
  if (form) form.onsubmit = event => {
    event.preventDefault();
    sendMessage(active.id, document.getElementById('followup').value, form.querySelector('button'));
  };
}

function compose(id, name, context) {
  if (!requireProfile()) return;
  target = id;
  document.getElementById('recipient').textContent = 'Message ' + name;
  document.getElementById('context').textContent = context;
  messageInput.value = '';
  sendButton.disabled = false;
  composeDialog.showModal();
}

async function sendMessage(recipient, value, button) {
  const body = value.trim();
  if (button.disabled || !body || !recipient || !requireProfile()) return;
  if (body.length > 2000) { toast('Messages must be 2000 characters or fewer.'); return; }
  const userId = currentUser.id;
  const version = pageVersion;
  button.disabled = true;
  try {
    const { error } = await musicalityClient.from('messages').insert({ recipient_id: recipient, body });
    if (userId !== currentUser?.id) return;
    if (error) throw error;
    if (version !== pageVersion) { toast('Message sent.'); return; }
    composeDialog.close();
    target = null;
    selected = recipient;
    page = 'messages';
    render();
    toast('Message sent.');
  } catch {
    if (userId === currentUser?.id) toast('Could not send the message. Check your connection and try again.');
  } finally { button.disabled = false; }
}
sendButton.onclick = () => sendMessage(target, messageInput.value, sendButton);

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { page: destination, filter: category, save, message, reply, remove, thread } = button.dataset;
  if (destination) { if(destination==='music') portfolioOwner=null; page = destination; render(); window.scrollTo(0, 0); }
  if (category) { filter = category; render(); }
  if(button.dataset.block)blockMember(button.dataset.block,button);
  if(button.dataset.report)reportMember(button.dataset.report,button);
  if (save) {
    toggleSaved(save, button);
  }
  if(button.dataset.portfolio){portfolioOwner=button.dataset.portfolio;page='music';render();}
  if (message) {
    const profile = directory.find(item => item.id === message);
    if (profile) compose(profile.id, profile.name, profile.looking || '');
  }
  if (reply) {
    const opportunity = listings.find(item => String(item.id) === reply);
    if (opportunity) compose(opportunity.owner_id, opportunity.profiles?.name || 'Musicality member', opportunity.title);
  }
  if (remove) removeOpportunity(button);
  if (thread && conversations.has(thread)) { selected = thread; drawMessages(); }
});

async function toggleSaved(id, button) {
  if (!currentUser || savedPending.has(id)) return;
  const userId = currentUser.id, version = pageVersion, pending = savedPending, remote = savedRemote;
  const removing = saved.includes(id);
  pending.add(id); button.disabled = true;
  try {
    if (remote) {
      const result = removing
        ? await musicalityClient.from('saved_profiles').delete().eq('owner_id',userId).eq('profile_id',id)
        : await musicalityClient.from('saved_profiles').insert({profile_id:id});
      if (result.error) throw result.error;
    }
    if (currentUser?.id !== userId || pending !== savedPending) return;
    saved = removing ? saved.filter(x => x !== id) : [...saved,id];
    if (!remote) {
      localStorage.setItem(storageKey('saved'),JSON.stringify(saved));
      toast('Saved on this browser only.');
    }
    if (version === pageVersion && page === 'discover') drawDirectory();
  } catch { if (currentUser?.id === userId) toast('Could not update saved profiles. Try again.'); }
  finally { pending.delete(id); button.disabled = false; }
}
