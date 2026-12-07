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
