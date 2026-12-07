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
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
