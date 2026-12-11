let activeProject=null;
async function loadProjects(){
 const result=await musicalityClient.from('projects').select('id,owner_id,title,description,archived').order('id',{ascending:false});
 if(result.error)throw result.error;
 const projects=result.data,userId=currentUser.id;
 const project=projects.find(p=>String(p.id)===String(activeProject));
 let posts=[],tasks=[],members=[],accepted=[];
 if(project){
  const results=await Promise.all([
   musicalityClient.from('project_posts').select('id,author_id,body,created_at').eq('project_id',project.id).order('id',{ascending:false}).limit(100),
   musicalityClient.from('project_tasks').select('id,title,done').eq('project_id',project.id).order('id'),
   musicalityClient.from('project_members').select('member_id').eq('project_id',project.id)
  ]);
  if(results.some(r=>r.error))throw new Error('Project unavailable');
  [posts,tasks,members]=results.map(r=>r.data);
  if(project.owner_id===userId&&!project.archived){
   const a=await musicalityClient.from('applications').select('id,note,opportunities!inner(owner_id,title)').eq('status','accepted').eq('opportunities.owner_id',userId);
   if(a.error)throw a.error;accepted=a.data;
  }
 }
 return ()=>{
  main.innerHTML=heading('Collaboration <em>studio.</em>','Private spaces for your creative projects.')+
   '<form class="edit" id="create-project"><label>Project title<input class="edit-input" name="title" required maxlength="120"></label><label>Description<textarea name="description" maxlength="2000"></textarea></label><button class="primary">Create project ↗</button></form>'+
   '<div class="filters">'+projects.map(p=>'<button class="chip" data-project="'+p.id+'">'+esc(p.title)+(p.archived?' · Archived':'')+'</button>').join('')+'</div>'+
   (project?'<section class="opp"><h2>'+esc(project.title)+'</h2><p class="user-copy">'+esc(project.description)+'</p><p class="hint">'+(members.length+1)+' members · '+(project.archived?'Archived':'Active')+'</p>'+
   (project.owner_id===userId?'<button class="side-link" id="archive-project">'+(project.archived?'Restore project':'Archive project')+'</button>':'')+
   '<h3>Discussion</h3>'+posts.slice().reverse().map(p=>'<div class="bubble user-copy"><small>'+ (p.author_id===userId?'You':'Collaborator')+'</small><p>'+esc(p.body)+'</p></div>').join('')+
   (!project.archived?'<form class="edit" id="project-post"><label>Message<textarea name="body" required maxlength="2000"></textarea></label><button class="primary">Post ↗</button></form>':'')+
   '<h3>Tasks</h3>'+tasks.map(t=>'<p>'+esc(t.title)+' · '+(t.done?'Done':'Open')+(!project.archived?' <button class="side-link" data-task="'+t.id+'" data-done="'+(!t.done)+'">'+(t.done?'Reopen':'Complete')+'</button>':'')+'</p>').join('')+
   (project.owner_id===userId&&!project.archived?'<form class="edit" id="project-task"><label>New task<input class="edit-input" name="title" required maxlength="200"></label><button class="primary">Add task</button></form><h3>Add accepted applicants</h3>'+accepted.map(a=>'<p>'+esc(a.opportunities?.title)+' · '+esc(a.note)+' <button class="side-link" data-accepted="'+a.id+'">Add member</button></p>').join(''):'')+'</section>':'<p class="empty">Select or create a project.</p>');
  const bind=(id,action)=>{const form=document.getElementById(id);if(form)form.onsubmit=e=>{e.preventDefault();if(!requireProfile())return;const v=Object.fromEntries(new FormData(form));for(const k of Object.keys(v))v[k]=v[k].trim();if(!Object.values(v)[0])return;recruitmentAction(form.querySelector('button'),()=>action(v));};};
  bind('create-project',v=>musicalityClient.from('projects').insert(v));
  main.querySelectorAll('[data-project]').forEach(b=>b.onclick=()=>{activeProject=b.dataset.project;render();});
  if(!project)return;
  bind('project-post',v=>musicalityClient.from('project_posts').insert({...v,project_id:project.id}));
  bind('project-task',v=>musicalityClient.from('project_tasks').insert({...v,project_id:project.id}));
  const archive=document.getElementById('archive-project');if(archive)archive.onclick=()=>recruitmentAction(archive,()=>musicalityClient.from('projects').update({archived:!project.archived}).eq('id',project.id));
  main.querySelectorAll('[data-task]').forEach(b=>b.onclick=()=>recruitmentAction(b,()=>musicalityClient.from('project_tasks').update({done:b.dataset.done==='true'}).eq('id',b.dataset.task)));
  main.querySelectorAll('[data-accepted]').forEach(b=>b.onclick=()=>recruitmentAction(b,()=>musicalityClient.rpc('musicality_project_add_accepted',{pid:project.id,aid:Number(b.dataset.accepted)})));
 };
}
