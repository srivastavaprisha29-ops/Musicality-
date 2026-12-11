const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = p => fs.readFileSync(p,'utf8');
function harness() {
 const elements = new Map();
 const document = {getElementById(id){if(!elements.has(id))elements.set(id,{close(){},value:'',style:{}});return elements.get(id)},addEventListener(){}};
 const context = vm.createContext({document,Map,clearTimeout,setTimeout});
 vm.runInContext(read('app.js'),context);
 return context;
}
test('user text is escaped',()=> {
 const c=harness();
 assert.equal(vm.runInContext('esc("<script>")',c),'&lt;script&gt;');
 assert.equal(vm.runInContext('esc(null)',c),'');
});
test('profile heading uses shared two argument renderer',()=>{
 assert.match(read('auth.js'), /heading\('Your sound\.<br>Your <em>identity\.<\/em>','Create your own profile/);
});
test('workspace reset clears previous account state',()=>{
 const c=harness();
 vm.runInContext("let currentUser=null; directory=[1]; listings=[2]; saved=[3]; selected='old'; target='old'; resetWorkspace()",c);
 assert.equal(vm.runInContext('directory.length+listings.length+saved.length+conversations.size',c),0);
 assert.equal(vm.runInContext('selected===null && target===null',c),true);
});
test('schema contains private defaults and participant policy',()=>{
 const sql=read('supabase/schema.sql');
 for(const table of ['profiles','opportunities','messages']) assert.match(sql,new RegExp('alter table public\\.'+table+' enable row level security','i'));
 assert.match(sql,/discoverable boolean not null default false/i);
 assert.match(sql,/auth\.uid\(\)\) in \(sender_id, recipient_id\)/i);
});

test('saved profile migration restricts ownership',()=>{
 const sql=read('supabase/migrations/002_saved_profiles.sql');
 assert.match(sql,/enable row level security/i);
 assert.match(sql,/primary key\(owner_id,profile_id\)/i);
 assert.match(sql,/grant insert\(profile_id\)/i);
 assert.equal((sql.match(/owner_id = \(select auth.uid\(\)\)/g)||[]).length,3);
});

test('read state migration limits updates to recipient and timestamp',()=>{
 const sql=read('supabase/migrations/003_message_read_realtime.sql');
 assert.match(sql,/grant update\(read_at\)/i);
 assert.match(sql,/security invoker/i);
 assert.match(sql,/where recipient_id=\(select auth.uid\(\)\)/i);
 assert.match(sql,/id<=through_id and read_at is null/i);
});
test('thread grouping keeps messages separated by peer',()=>{
 const c=harness();
 vm.runInContext("messageRows=[{id:3,sender_id:'a',recipient_id:'b'},{id:2,sender_id:'c',recipient_id:'a'},{id:1,sender_id:'b',recipient_id:'a'}]; rebuildThreads('a')",c);
 assert.equal(vm.runInContext("conversations.get('b').messages.length",c),2);
 assert.equal(vm.runInContext("conversations.get('c').messages.length",c),1);
});

test('recruitment migration restricts application ownership and transitions',()=>{
 const sql=read('supabase/migrations/004_recruitment.sql');
 assert.match(sql,/unique\(opportunity_id,applicant_id\)/i);
 assert.match(sql,/grant insert\(opportunity_id,note\)/i);
 assert.match(sql,/a.status='pending'/i);
 assert.match(sql,/decision='withdrawn' and a.applicant_id=\(select auth.uid\(\)\)/i);
 assert.match(sql,/o.owner_id=\(select auth.uid\(\)\) and o.status='open'/i);
 assert.doesNotMatch(sql,/grant update[^;]*on public.applications/i);
});

test('project migration enforces membership and archive boundaries',()=>{
 const sql=read('supabase/migrations/005_projects.sql');
 for(const table of ['projects','project_members','project_posts','project_tasks']) assert.match(sql,new RegExp('alter table public\\.'+table+' enable row level security','i'));
 assert.match(sql,/not writable or not p.archived/i);
 assert.match(sql,/a.status='accepted' and o.owner_id=\(select auth.uid\(\)\)/i);
 assert.match(sql,/grant update\(done\) on public.project_tasks/i);
 assert.doesNotMatch(sql,/grant insert[^;]*on public.project_members/i);
});
test('studio is loaded before authentication',()=>{
 const html=read('index.html');
 assert.match(html,/data-page="projects"/);
 assert.ok(html.indexOf('src="projects.js"')>0);
 assert.ok(html.indexOf('src="projects.js"')<html.indexOf('src="auth.js"'));
});

test('music URL and upload validation',()=>{
 const c=vm.createContext({URL});
 vm.runInContext(read('music.js'),c);
 assert.equal(vm.runInContext("musicLink('https://open.spotify.com/track/example')",c),'https://open.spotify.com/track/example');
 for(const url of ['javascript:alert(1)','https://open.spotify.com.evil.test/track/a','http://youtu.be/a','https://user@youtu.be/a']) assert.equal(vm.runInContext('musicLink('+JSON.stringify(url)+')',c),null);
 assert.equal(vm.runInContext("validAudio({type:'audio/mpeg',size:20971520})",c),true);
 assert.equal(vm.runInContext("validAudio({type:'audio/mpeg',size:20971521})",c),false);
 assert.equal(vm.runInContext("validAudio({type:'text/html',size:100})",c),false);
});
test('track storage is private and metadata owner-scoped',()=>{
 const sql=read('supabase/migrations/006_music_portfolio.sql');
 assert.match(sql,/musicality-audio',false,20971520/i);
 assert.match(sql,/alter table public.tracks enable row level security/i);
 assert.match(sql,/visible boolean not null default false/i);
 assert.match(sql,/split_part\(object_path,'\/',1\)=owner_id::text/i);
});

test('compatibility scoring is bounded, explainable and ignores empty preferences',()=>{
 const c=vm.createContext({});
 vm.runInContext(read('discovery.js'),c);
 assert.equal(vm.runInContext("matchProfile({},{}).score",c),0);
 assert.equal(vm.runInContext("matchProfile({genres:'Jazz',city:'Paris',role:'Singer',looking:'Producer'},{genres:'jazz',city:'paris',role:'producer',looking:'singer'}).score",c),100);
 assert.equal(vm.runInContext("matchProfile({genres:'Jazz, Jazz, Rock'},{genres:'jazz'}).score",c),25);
});
test('safety policies restrict new messages and report access',()=>{
 const sql=read('supabase/migrations/007_safety.sql');
 assert.match(sql,/messages_block_boundary.*as restrictive for insert/i);
 assert.match(sql,/grant insert\(reported_id,reason,details\)/i);
 assert.doesNotMatch(sql,/grant select[^;]*on public.member_reports/i);
});
