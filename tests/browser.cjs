const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try {
 const page=await browser.newPage();
 await page.route('https://cdn.jsdelivr.net/**',route=>route.fulfill({contentType:'application/javascript',body:`
 window.supabase={createClient:()=>({
 auth:{onAuthStateChange(cb){setTimeout(()=>cb('INITIAL_SESSION',null),0)},signInWithPassword:async()=>({error:{message:'Invalid credentials'}}),signUp:async()=>({data:{session:null}}),resetPasswordForEmail:async()=>({error:null})}
 })};`}));
 await page.goto('http://127.0.0.1:8000/');
 await page.locator('#auth-dialog').waitFor({state:'visible'});
 await page.locator('[data-auth-mode=signup]').click();
 await page.locator('#auth-name').fill('Test musician');
 await page.locator('#auth-email').fill('test@example.invalid');
 await page.locator('#auth-password').fill('test-password');
 await page.locator('#auth-submit').click();
 await page.getByText('Check your email for a confirmation link',{exact:false}).waitFor();
 await page.locator('#auth-email').fill('test@example.invalid');
 await page.locator('#auth-password').fill('test-password');
 await page.locator('#auth-submit').click();
 await page.getByText('Invalid credentials',{exact:true}).waitFor();
 await page.locator('#forgot-password').click();
 await page.getByText('If an account exists',{exact:false}).waitFor();
 await page.setViewportSize({width:375,height:812});
 assert.equal(await page.locator('#auth-dialog').isVisible(),true);
 console.log('Mocked browser authentication checks passed');

 const signed=await browser.newPage();
 const errors=[];signed.on('pageerror',e=>errors.push(e.message));
 await signed.route('https://cdn.jsdelivr.net/**',route=>route.fulfill({contentType:'application/javascript',body:`
 (()=>{
 const me={id:'00000000-0000-0000-0000-000000000001',user_metadata:{name:'Test musician'}};
 const profile={id:me.id,name:'Test musician',role:'Producer',city:'Paris',genres:'Jazz',looking:'Singer',prompt:'',kind:'Individuals',discoverable:true};
 const peer={...profile,id:'00000000-0000-0000-0000-000000000002',name:'Test singer',role:'Singer'};
 function query(table){let single=false,own=false;const q={};for(const k of ['select','order','limit','neq','or','lt','in','insert','delete','update','upsert'])q[k]=()=>q;
 q.eq=(k,v)=>{if(k==='id'&&v===me.id)own=true;return q};q.maybeSingle=q.single=()=>{single=true;return q};
 q.then=(resolve,reject)=>Promise.resolve({data:table==='profiles'?(single||own?profile:[peer]):[],error:null}).then(resolve,reject);return q;}
 window.supabase={createClient:()=>({auth:{onAuthStateChange(cb){setTimeout(()=>cb('INITIAL_SESSION',{user:me}),0)},signOut:async()=>({error:null})},from:query,rpc:async()=>({data:false,error:null}),channel:()=>{const c={on:()=>c,subscribe:()=>c};return c},removeChannel:async()=>{}})};
 })();
 `}));
 await signed.goto('http://127.0.0.1:8000/');
 try { await signed.getByText('Test singer',{exact:true}).waitFor(); } catch(e) { console.error('Authenticated startup:',errors,await signed.locator('body').innerText()); throw e; }
 await signed.locator('[data-save]').first().click();
 await signed.locator('[data-message]').first().click();
 await signed.locator('#compose').waitFor({state:'visible'});
 await signed.locator('#compose .close').click();
 for(const width of [1440,768,375,320]){
  await signed.setViewportSize({width,height:900});
  assert.ok(await signed.locator('#logout').isVisible(),'Logout hidden at '+width);
  for(const route of ['discover','explore','messages','music','projects','profile','safety','moderation']){
   await signed.locator('[data-page="'+route+'"]:visible').first().click();
   await signed.locator('#main h1').waitFor();
   assert.equal(await signed.locator('#main #retry').count(),0,'Route failed: '+route);
   assert.ok(await signed.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow: '+route+' at '+width);
  }
 }
 await signed.locator('#logout').click();
 await signed.locator('#auth-dialog').waitFor({state:'visible'});
 assert.equal(await signed.locator('#main').innerText(),'');
 assert.deepEqual(errors,[]);
 console.log('Authenticated mocked navigation and responsive checks passed');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
