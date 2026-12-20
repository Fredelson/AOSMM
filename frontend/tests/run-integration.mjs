/** Zero-dependency, real-browser frontend tests.
 * Uses Chromium/Chrome/Edge via DevTools with a disposable profile and private temporary Vite port.
 * Never touches the normal browser profile, normal app port or real saved records.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import process from "node:process";

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const profile=mkdtempSync(join(tmpdir(),"aosmm-step15-test-"));
const children=[];
let ws;
const failures=[];
function assert(condition,message){if(!condition)throw Error(message);}
async function until(test, label, timeout=30000){
    const end=Date.now()+timeout;
    let last;
    while(Date.now()<end){try{const value=await test();if(value)return value;}catch(e){last=e;}await sleep(200);}
    throw Error("Timed out: "+label+(last?" ("+last.message+")":""));
}
function start(executable,args,env=process.env){
    const child=spawn(executable,args,{stdio:["ignore","pipe","pipe"],windowsHide:true,env});
    let output="";
    child.stdout.on("data",d=>output+=d);child.stderr.on("data",d=>output+=d);
    child.on("error",e=>output+=e.message);
    children.push({child,get output(){return output;}});
    return child;
}
async function freePort(){
    const server=createServer();
    await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
    const port=server.address().port;
    await new Promise(resolve=>server.close(resolve));
    return port;
}
function browserPath(){
    const e=process.env;
    const candidates=[e.AOSMM_TEST_BROWSER,
        ...(process.platform==="win32"?[
            join(e["ProgramFiles(x86)"]||"C:\\Program Files (x86)","Microsoft","Edge","Application","msedge.exe"),
            join(e.ProgramFiles||"C:\\Program Files","Microsoft","Edge","Application","msedge.exe"),
            join(e.ProgramFiles||"C:\\Program Files","Google","Chrome","Application","chrome.exe"),
            join(e.LOCALAPPDATA||"C:\\Users\\Default","Google","Chrome","Application","chrome.exe")
        ]:process.platform==="darwin"?["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"]:["/usr/bin/chromium","/usr/bin/chromium-browser","/usr/bin/google-chrome","/usr/bin/microsoft-edge"])];
    const browser=candidates.find(path=>path&&existsSync(path));
    if(!browser)throw Error("No Chromium, Chrome or Edge executable found. Set AOSMM_TEST_BROWSER to its full path.");
    return browser;
}
let id=0;
const pending=new Map();
const errors=[];
function command(method,params={}){
    return new Promise((resolve,reject)=>{
        const call=++id;
        const timer=setTimeout(()=>{pending.delete(call);reject(Error("CDP timeout: "+method));},20000);
        pending.set(call,{resolve,reject,timer});
        ws.send(JSON.stringify({id:call,method,params}));
    });
}
async function evaluate(expression){
    const response=await command("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});
    if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description||response.exceptionDetails.text||"Browser evaluation failed");
    return response.result.value;
}
async function visit(path){
    await command("Page.navigate",{url:origin+path});
    await until(()=>evaluate("location.pathname === "+JSON.stringify(path.split("?")[0])+" && document.readyState === 'complete'"),"load "+path);
}
async function has(text,timeout=30000){
    await until(()=>evaluate("document.body.innerText.includes("+JSON.stringify(text)+")"),"visible "+text,timeout);
}
async function click(label){
    await until(()=>evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>!b.disabled&&b.getClientRects().length&&b.textContent.trim().toLowerCase()===${JSON.stringify(label.toLowerCase())});if(!b)return false;b.click();return true;})()`),"button "+label);
}
async function check(name,fn){try{await fn();console.log("PASS",name);}catch(e){failures.push(name+": "+e.message);console.error("FAIL",name,e.message);}}
let origin;
try{
    const port=await freePort();
    origin="http://127.0.0.1:"+port;
    const token=randomUUID();
    start(process.execPath,["node_modules/vite/bin/vite.js","--host","127.0.0.1","--port",String(port),"--strictPort","--mode","integration-test"],{...process.env,VITE_AOSMM_TEST_TOKEN:token});
    await until(async()=>{const response=await fetch(origin+"/tests/integration.html");return response.ok;},"isolated Vite server");
    const args=["--headless=new","--disable-gpu","--disable-dev-shm-usage","--no-first-run","--no-default-browser-check","--disable-background-networking","--remote-debugging-port=0","--user-data-dir="+profile,"--window-size=1440,1000","about:blank"];
    if(process.platform==="linux")args.unshift("--no-sandbox");
    start(browserPath(),args);
    const active=join(profile,"DevToolsActivePort");
    await until(()=>existsSync(active),"browser DevTools port");
    const debugPort=Number(readFileSync(active,"utf8").split(/\r?\n/)[0]);
    const tabs=await until(async()=>{const r=await fetch("http://127.0.0.1:"+debugPort+"/json/list");const t=await r.json();return t.find(x=>x.type==="page");},"browser target");
    ws=new WebSocket(tabs.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
    ws.addEventListener("message",event=>{
        const message=JSON.parse(event.data);
        const p=pending.get(message.id);
        if(p){clearTimeout(p.timer);pending.delete(message.id);message.error?p.reject(Error(message.error.message)):p.resolve(message.result);}
        if(message.method==="Runtime.consoleAPICalled"&&["warning","error"].includes(message.params.type)){
            const line=message.params.args.map(arg=>arg.value||arg.description||"").join(" ");
            if(line.includes("React does not recognize")||line.includes("Invalid DOM property"))errors.push(line);
        }
        if(message.method==="Runtime.exceptionThrown")errors.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);
    });
    await command("Runtime.enable");await command("Page.enable");
    // Mock authentication and SQL workspace API contracts in this disposable browser profile.
    // Real password/JWT/authorization tests are run by the backend suite and live installer test.
    await command("Page.addScriptToEvaluateOnNewDocument",{source:`(()=>{
        const original=window.fetch.bind(window);
        window.fetch=async(input,options={})=>{
            const url=new URL(typeof input==="string"?input:input.url,location.href);
            if(url.port!=="4000"||!url.pathname.startsWith("/api/v1/"))return original(input,options);
            const user={id:"integration-user",email:"integration@example.test",displayName:"Integration Administrator",enabled:true,roles:sessionStorage.getItem("test-role")==="STAFF"?["STAFF"]:["ADMINISTRATOR"],mustChangePassword:false};
            const respond=(status,data,error)=>new Response(JSON.stringify(status<400?{ok:true,data}:{ok:false,error}),{status,headers:{"Content-Type":"application/json"}});
            if(url.pathname.endsWith("/auth/refresh")||url.pathname.endsWith("/auth/login")){
                if(sessionStorage.getItem("test-signedout")==="1"&&!url.pathname.endsWith("/auth/login"))return respond(401,null,{code:"AUTH_REQUIRED",message:"Sign in"});
                sessionStorage.removeItem("test-signedout");return respond(200,{user,accessToken:"test-only-token"});
            }
            if(url.pathname.endsWith("/auth/me"))return respond(200,user);
            if(url.pathname.endsWith("/admin/local-decisions"))return user.roles.includes("ADMINISTRATOR")?respond(200,JSON.parse(options.body).items.map(x=>({id:"browser-test-"+x.id,fingerprint:x.fingerprint}))):respond(403,null,{code:"FORBIDDEN",message:"Administrator required"});
            if(url.pathname.endsWith("/auth/logout")){sessionStorage.setItem("test-signedout","1");return respond(200,{signedOut:true});}
            if(url.pathname.includes("/ai/"))return (await import("/tests/ai-mock.js")).aiMock(url,options,user,respond);
            if(url.pathname.includes("/automation/"))return (await import("/tests/automation-mock.js")).automationMock(url,options,user,respond);
            if(url.pathname.includes("/analytics/"))return (await import("/tests/analytics-mock.js")).analyticsMock(url,options,user,respond);
            if(url.pathname.includes("/social"))return (await import("/tests/social-mock.js")).socialMock(url,options,user,respond);
            if(url.pathname.includes("/execution/"))return (await import("/tests/execution-mock.js")).executionMock(url,options,user,respond);
            if(url.pathname.includes("/queue"))return (await import("/tests/queue-mock.js")).queueMock(url,options,user,respond);
            if(url.pathname.includes("/workspace/"))return (await import("/tests/workspace-mock.js")).workspaceMock(url,options,user,respond);
            if(url.pathname.endsWith("/admin/users"))return respond(200,[user]);
            if(url.pathname.endsWith("/admin/activity"))return user.roles.includes("ADMINISTRATOR")?respond(200,[{id:"test-audit",createdAt:"2026-12-19T08:00:00Z",action:"LOGIN_SUCCESS",actor:{email:"staff@example.test"},entityType:"RefreshSession",entityId:"test-session"}]):respond(403,null,{code:"FORBIDDEN",message:"Administrator required"});
            if(url.pathname.endsWith("/auth/sessions"))return respond(200,[{id:"test-session",current:true,createdAt:"2026-12-19T08:00:00Z",lastUsedAt:"2026-12-19T08:00:00Z",expiresAt:"2026-12-20T08:00:00Z"}]);
            return respond(404,null,{code:"NOT_FOUND",message:"Not found"});
        };
    })()`});
    await visit("/tests/integration.html?token="+token);
    const tests=await until(()=>evaluate("window.__AOSMM_TEST_RESULTS__"),"IndexedDB and workflow checks",90000);
    for(const result of tests.results){console.log(result.ok?"PASS":"FAIL",result.name);if(!result.ok)failures.push(result.name+": "+result.error);}
    // The publication-receipt regression adds the sixteenth repository case.
    // Keep this exact count so an incomplete or prematurely terminated run cannot pass.
    assert(tests.results.length===16&&new Set(tests.results.map(r=>r.name)).size===16,
        "Incomplete repository test run: expected 16 distinct checks, received "+tests.results.length);
    assert(tests.results.every(r=>r.ok),"Repository checks failed");
    const fixture=tests.fixture;
    await check("Dashboard shows persisted counts, title, configured handle and no sample data",async()=>{
        await visit("/dashboard");await has("Shared database records");await has("Saved scheduled records");await has("@integration-fb");
        assert(!await evaluate("document.body.innerText.includes('Sample data')"),"Mock dashboard still visible");
    });
    await check("Calendar route loads saved calendar events",async()=>{
        await visit("/calendar?date="+fixture.scheduledDate);await until(()=>evaluate("!!document.querySelector('.fc-event')"),"calendar event");await has("Integration draft");
    });
    await check("Manage Posts links honor exact post ID and status",async()=>{
        await visit("/manage-posts?postId="+encodeURIComponent(fixture.scheduledId));await has("Showing the selected saved record.");await has("Integration draft");
        assert(!await evaluate("document.body.innerText.includes('Batch pending')"),"ID link not filtered");
        await visit("/manage-posts?status=draft");await has("Dashboard draft record");
        assert(!await evaluate("document.querySelector('tbody').innerText.includes('Integration draft')"),"Status link not filtered");
    });
    await check("Approval Center reviews exact destination and arms it in one confirmation",async()=>{
        await evaluate(`localStorage.setItem("aosmm-test-social-fixture",JSON.stringify([{platformId:"facebook",status:"VERIFIED",version:1,displayName:"Fixture business",externalAccountId:"42"}]));true`);
        await visit("/approval-center?postId="+encodeURIComponent(fixture.pendingId));await has("Batch pending");await click("approve");await has("Confirm approve");
        await has("Fixture business (42)");await has("Manual publishing required");await click("Confirm approval & schedule");await has("Post changes saved.");
        const binding=await evaluate(`JSON.parse(localStorage.getItem("aosmm-test-execution-"+${JSON.stringify(fixture.pendingId)}+"facebook"))`);
        assert(binding?.state==="ARMED"&&binding.reason==="APPROVAL_AUTHORIZED"&&binding.accountId==="42","Single approval did not arm reviewed destination");
        assert(!await evaluate(`localStorage.getItem("aosmm-test-execution-"+${JSON.stringify(fixture.pendingId)}+"instagram")`),"Unsupported target armed");
        await visit("/manage-posts?postId="+encodeURIComponent(fixture.pendingId));await has("Scheduled");
        const status=await evaluate(`(async()=>{const r=await import('/src/utils/postDatabase.js');return (await r.readPosts()).find(p=>p.id===${JSON.stringify(fixture.pendingId)}).status})()`);
        assert(status==="scheduled","Approval was not persisted");
        await visit("/publishing-queue");await has("Batch pending");
        await until(()=>evaluate(`(()=>{const row=[...document.querySelectorAll('tbody tr')].find(r=>r.innerText.includes('Batch pending')&&r.querySelector('[aria-label=Facebook]'));const btn=row&&[...row.querySelectorAll('button')].find(b=>b.textContent.trim()==='Publication details');if(!btn)return false;btn.click();return true;})()`),"single approval details");
        await has("Authorized · waiting for due time");
        assert(!await evaluate(`[...document.querySelectorAll('[role="dialog"] button')].some(b=>b.textContent.trim()==='Authorize scheduled publication')`),"Second approval still offered");
        await click("Close");await evaluate(`localStorage.removeItem("aosmm-test-social-fixture");true`);
    });
    await check("Media Library deep link displays saved renamed file",async()=>{
        await visit("/media-library?mediaId="+encodeURIComponent(fixture.mediaId));await has("Renamed integration flyer");await has("Showing the selected media record.");
        await click("Delete");await has("Files referenced by saved posts will be skipped.");
        await until(()=>evaluate(`(()=>{const b=[...document.querySelectorAll('[role="dialog"] button')].find(b=>!b.disabled&&b.textContent.trim()==="Delete");if(!b)return false;b.click();return true;})()`),"confirm media deletion");
        await has("0 removed; 1 protected by saved posts.");
    });
    await check("Create Content saves and submits through the actual wizard",async()=>{
        await visit("/create-content");await has("Shared drafts and approval requests");
        await until(()=>evaluate(`(()=>{const input=document.querySelector('input[name="title"]');if(!input)return false;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Wizard UI integration draft');input.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`),"title field");
        await click("Save as Draft");await has("Draft saved.");
        const savedDraft=await evaluate(`(async()=>{const r=await import('/src/utils/postDatabase.js');return (await r.readPosts()).find(p=>p.values.title==='Wizard UI integration draft')?.status})()`);
        assert(savedDraft==="draft","UI draft not persisted");
        await click("Next Step");
        await until(()=>evaluate(`(()=>{const b=document.querySelector('input[aria-label="Select Facebook"]');if(!b||b.disabled||!b.getClientRects().length)return false;b.click();return true;})()`),"select Facebook");
        await click("Next Step");
        await until(()=>evaluate(`(()=>{const b=document.querySelector('input[aria-label="Publish After Approval"]');if(!b||!b.getClientRects().length)return false;b.click();return true;})()`),"after approval schedule");
        await click("Review & Submit");await click("Submit for Approval");await has("Submitted for administrator approval.");
        await visit("/approval-center");await has("Wizard UI integration draft");
    });
    await check("Analytics renders real records and reporting controls",async()=>{
        await visit("/analytics");await has("Content CSV");await has("Recorded approval decisions");await has("Performance rankings are unavailable");
    });
    await check("Settings deep link opens Social Accounts and saved handle",async()=>{
        await visit("/settings?tab=social-accounts");await has("Public handles remain local planning preferences");await until(()=>evaluate("[...document.querySelectorAll('input')].some(i=>i.value==='@integration-fb')"),"saved handle");
    });
    await check("Global search opens the exact saved post",async()=>{
        await visit("/dashboard");await has("Shared database records");
        await until(()=>evaluate(`(()=>{const i=document.querySelector('input[aria-label="Search pages, posts and media"]');if(!i)return false;i.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'Batch pending');i.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`),"global search field");
        await until(()=>evaluate(`(()=>{const option=[...document.querySelectorAll('[role="option"]')].find(e=>e.textContent.trim()==="Batch pending");if(!option)return false;option.click();return true;})()`),"global search result");
        await until(()=>evaluate("location.search.includes("+JSON.stringify(fixture.pendingId)+")"),"exact post link");
        await has("Showing the selected saved record.");
    });
    await check("Cross-document commit refreshes another open app view",async()=>{
        const id=await evaluate(`(async()=>{const m=await import('/src/stores/usePostStore.js');const s=m.default.getState();await s.load();const prior=s.posts.find(p=>p.values.title==='After approval only');return (await s.save({...prior.values,title:'Cross document pending'},'pendingApproval')).id})()`);
        await evaluate(`(()=>{const frame=document.createElement('iframe');frame.id='step14-peer';frame.src='/manage-posts?postId='+encodeURIComponent(${JSON.stringify(id)});frame.style.width='800px';frame.style.height='600px';document.body.append(frame);return true;})()`);
        await until(()=>evaluate("document.querySelector('#step14-peer')?.contentDocument?.querySelector('tbody')?.innerText.includes('Pending approval')"),"peer pending record");
        await evaluate(`(async()=>{const m=await import('/src/stores/usePostStore.js');const s=m.default.getState();await s.load();await s.mutate([m.default.getState().posts.find(p=>p.id===${JSON.stringify(id)})],'approve');return true})()`);
        await until(()=>evaluate("document.querySelector('#step14-peer')?.contentDocument?.querySelector('tbody')?.innerText.includes('Approved')"),"peer updated approval");
        await evaluate("document.querySelector('#step14-peer').remove();true");
    });
    await check("Campaign grouping opens real saved matching posts",async()=>{
        await visit("/campaigns");await has("Dubai winter");await click("View posts");await has("Campaign: Dubai winter");await has("Five channel campaign");
    });
    await check("Server queue pause persists across reload without external job",async()=>{
        await visit("/publishing-queue");await has("New administrator approvals automatically authorize eligible reviewed destinations");await has("Queue active");await click("Pause queue");await has("Queue paused");await visit("/publishing-queue");await has("Queue paused");await click("Resume queue");await has("Queue active");
    });
    await check("Meta identity controls verify and disconnect without persisting browser access token",async()=>{
        await visit("/settings?tab=social-accounts");await has("Verify and connect");
        await until(()=>evaluate(`(()=>{const label=[...document.querySelectorAll('label')].find(x=>x.textContent.includes('Expected Facebook Page ID'));const identity=label&&document.getElementById(label.htmlFor);const password=document.querySelector('input[type=password]');if(!identity||!password||password.disabled)return false;for(const [input,value] of [[identity,'42'],[password,'AOSMM_BROWSER_TEST_FIXTURE_TOKEN']]){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));}return true})()`),"connection form");
        await click("Verify and connect");await has("Fixture business");
        assert(!await evaluate("JSON.stringify(localStorage).includes('AOSMM_BROWSER_TEST_FIXTURE_TOKEN')"),"Token persisted");
        assert(!await evaluate("document.querySelector('input[type=password]')?.value"),"Token input retained");
        await click("Disconnect locally");await has("Local credential removed");
    });
    await check("Manual queue preparation shows approved caption without claiming publication",async()=>{
        await evaluate(`(async()=>{const m=await import('/src/stores/usePostStore.js');const s=m.default.getState();await s.load();const prior=s.posts.find(p=>p.values.title==='After approval only');if(!prior)throw Error('Missing fixture');const p=await s.save({...prior.values,title:'Manual X approval fixture',platforms:['x'],platformCaptions:{x:'Approved manual caption'},media:[]},'pendingApproval');await s.mutate([p],'approve');})()`);
        await visit("/publishing-queue");await has("Manual X approval fixture");
        await until(()=>evaluate(`(()=>{const row=[...document.querySelectorAll('tbody tr')].find(r=>r.innerText.includes('Manual X approval fixture'));const btn=row&&[...row.querySelectorAll('button')].find(b=>b.textContent.trim()==='Publication details');if(!btn)return false;btn.click();return true;})()`),"X publication details");
        await has("Reserve manual handoff");await click("Reserve manual handoff");await has("Manual handoff · not published");
        assert(await evaluate("document.querySelector('[role=dialog] textarea').value==='Approved manual caption'"),"Approved platform override mismatch");
        await click("Close");
    });
    await check("Older unarmed targets require explicit destination review and support cancellation before dispatch",async()=>{
        await visit("/publishing-queue");await has("Integration draft");
        await until(()=>evaluate(`(()=>{const row=[...document.querySelectorAll('tbody tr')].find(r=>r.innerText.includes('Integration draft')&&r.querySelector('[aria-label=Facebook]'));const btn=row&&[...row.querySelectorAll('button')].find(b=>b.textContent.trim()==='Publication details');if(!btn)return false;btn.click();return true;})()`),"Facebook details");
        await has("Authorize scheduled publication");await click("Authorize scheduled publication");await has("This authorizes one actual external post");await click("Confirm external publication");await has("Authorized · waiting for due time");await click("Cancel authorization");await has("Authorization cancelled");await click("Close");
    });
    await check("Five-account settings and unavailable social data interface",async()=>{
        await visit("/settings?tab=social-accounts");await has("Threads account");await has("X (Twitter) account");await has("Paid API disabled");
        await visit("/analytics");await has("Social media insights");await click("Social media insights");await has("No verified API snapshots");await has("N/A");await click("Comments");await has("No actual comment records");await click("Growth & performance");await has("Followers: N/A");if(process.env.AOSMM_REVIEW_SCREENSHOT){const shot=await command("Page.captureScreenshot",{format:"png"});writeFileSync(process.env.AOSMM_REVIEW_SCREENSHOT,Buffer.from(shot.data,"base64"));}
    });
    await check("Analytics manual follower data stays separate from verified source",async()=>{
        await click("Record followers");await has("Record follower measurement");
        await until(()=>evaluate(`(()=>{const labels=[...document.querySelectorAll('[role=dialog] label')];for(const [name,value] of [['Account handle or numeric ID','fixture_account'],['Followers','42']]){const l=labels.find(x=>x.textContent.trim()===name);const input=l&&document.getElementById(l.htmlFor);if(!input)return false;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));}return true;})()`),"manual follower inputs");
        await click("Save measurement");await has("Manual observation saved.");await has("Followers: 42");
        await until(()=>evaluate(`(()=>{const node=[...document.querySelectorAll('[role=combobox]')].find(x=>x.textContent.includes('Manual observations'));if(!node)return false;node.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));return true;})()`),"source select");
        await until(()=>evaluate(`(()=>{const option=[...document.querySelectorAll('[role=option]')].find(x=>x.textContent==='Official API snapshots');if(!option)return false;option.click();return true;})()`),"official source");await has("Followers: N/A");
        assert(!await evaluate("document.body.innerText.includes('Followers: 42')"),"Manual values leaked into API source");
    });
    await check("Local workflow opt-in, ephemeral key, test acknowledgement and history",async()=>{
        await visit("/settings?tab=automation");await has("Automation disabled");await has("No key configured");await click("Generate key");
        const generated=await evaluate(`(()=>{const l=[...document.querySelectorAll('label')].find(x=>x.textContent.includes('New shared key'));return document.getElementById(l.htmlFor).value;})()`);
        assert(/^[a-f0-9]{64}$/.test(generated),"Invalid generated key");
        await until(()=>evaluate(`(()=>{const label=[...document.querySelectorAll('label')].find(x=>x.textContent.includes('Enable automatic notifications'));const input=label?.querySelector('input');if(!input)return false;input.click();return true;})()`),"enable notification switch");
        await click("Save automation settings");await has("Automation settings saved.");await has("Automation enabled");await has("Key configured");
        assert(!await evaluate("JSON.stringify(localStorage).includes("+JSON.stringify(generated)+")||JSON.stringify(sessionStorage).includes("+JSON.stringify(generated)+")"),"Webhook secret persisted in browser");
        assert(!await evaluate(`[...document.querySelectorAll('input')].some(x=>x.value===${JSON.stringify(generated)})`),"Key retained in form");
        await click("Queue test notification");await has("Test notification queued.");await has("Test notification");await has("ACKNOWLEDGED");
        await visit("/settings?tab=automation");await has("Automation enabled");await has("Test notification");
    });
    await check("Local AI configuration and explicit draft application",async()=>{
        await visit("/settings?tab=ai");await has("Server AI: Disabled");await click("Refresh local models");await has("Local model list refreshed.");
        await until(()=>evaluate(`(()=>{const el=document.querySelector('[role="combobox"][aria-labelledby]');const list=[...document.querySelectorAll('[role="combobox"]')];const model=list.find(e=>e.getAttribute('aria-labelledby')&&document.getElementById(e.getAttribute('aria-labelledby').split(' ')[0])?.textContent.includes("Installed local model"));if(!model&&!el)return false;(model||el).dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true;})()`),"model selector");
        await until(()=>evaluate(`(()=>{const el=[...document.querySelectorAll('[role="option"]')].find(e=>e.textContent==="diagnostic:latest");if(!el)return false;el.click();return true;})()`),"select diagnostic model");
        await until(()=>evaluate(`(()=>{const el=[...document.querySelectorAll('input[type="checkbox"]')].find(e=>e.closest('label')?.textContent.includes("Enable local AI"));if(!el)return false;el.click();return true;})()`),"enable local AI");
        await click("Save server AI settings");await has("Server AI: Enabled");
        await visit("/create-content");await click("AI Assistant");await has("AI Caption Assistant");
        await until(()=>evaluate(`(()=>{const el=document.querySelector('[role="dialog"] textarea');if(!el)return false;Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,"Verified travel facts");el.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`),"AI instructions");
        await click("Generate Caption");
        await until(()=>evaluate(`[...document.querySelectorAll('textarea')].some(e=>e.value==="Local AI integration draft")`),"generated draft");
        await click("Apply Caption");await until(()=>evaluate(`[...document.querySelectorAll('textarea')].some(e=>e.value==="Local AI integration draft")`),"applied editable draft");
    });
    await check("Campaign create wizard has five selectable social channels and templates",async()=>{
        await visit("/create-content");await has("Caption & hashtag library");await click("Caption & hashtag library");await has("Travel tags");await click("Close");
        await until(()=>evaluate(`(()=>{const input=document.querySelector('input[name="title"]');if(!input)return false;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Five platform wizard');input.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`),"title field");
        await click("Next Step");await has("Threads");await has("X (Twitter)");
        await until(()=>evaluate(`(()=>{const b=document.querySelector('input[aria-label="Select Threads"]');if(!b||b.disabled||!b.getClientRects().length)return false;b.click();return true;})()`),"select Threads");
        await has("Threads caption override");
    });
    await check("Bulk schedule and recurrence dialog render real dates and approval guard",async()=>{
        await visit("/manage-posts?postId="+encodeURIComponent(fixture.campaignPost));await has("Five channel campaign");
        await until(()=>evaluate(`(()=>{const b=document.querySelector('input[aria-label="Select Five channel campaign"]');if(!b||b.disabled)return false;b.click();return true;})()`),"select actual campaign post");
        await click("Bulk schedule");await has("Bulk schedule selected posts");await has("All selected changes commit together");await click("Cancel");
        await click("Repeat");await has("Create recurring drafts");await has("No approval is copied");
        await click("Cancel");
    });
    await check("Ten-item administrator sidebar, compact 100% layout and scroll",async()=>{
        await command("Emulation.setDeviceMetricsOverride",{width:1280,height:800,deviceScaleFactor:1,mobile:false});
        await visit("/dashboard");await has("AOSMM Dashboard");
        const labels=await evaluate(`[...document.querySelectorAll('nav[aria-label="Main navigation"] a')].map(a=>a.getAttribute("aria-label"))`);
        assert(JSON.stringify(labels)===JSON.stringify(["Dashboard","Create Content","Calendar","Media Library","Manage Posts","Campaigns","Publishing Queue","Approval Center","Analytics & Reporting","Settings"]),"Unexpected navigation: "+JSON.stringify(labels));
        assert(await evaluate(`(()=>{const n=document.querySelector('nav[aria-label="Main navigation"]');const a=document.querySelector('[data-sidebar-artwork]');return n.getBoundingClientRect().bottom<=a.getBoundingClientRect().top+1;})()`),"Artwork intersects navigation");
        await command("Emulation.setDeviceMetricsOverride",{width:1280,height:440,deviceScaleFactor:1,mobile:false});
        await until(()=>evaluate(`(()=>{const n=document.querySelector('nav[aria-label="Main navigation"]');return n.scrollHeight>n.clientHeight&&getComputedStyle(n).overflowY==="auto";})()`),"independent short-screen scrolling");
        assert(await evaluate(`(()=>{const n=document.querySelector('nav[aria-label="Main navigation"]');n.scrollTop=n.scrollHeight;const a=n.querySelector('[aria-label="Settings"]');return a.getBoundingClientRect().bottom<=n.getBoundingClientRect().bottom+2;})()`),"Settings unreachable when scrolling");
        await command("Emulation.clearDeviceMetricsOverride");
    });
    await check("Administrative tools are embedded under Settings and sessions in profile",async()=>{
        await visit("/settings");await has("Company branding");
        const labels=await evaluate(`[...document.querySelectorAll('[role="tab"]')].map(e=>e.textContent.trim())`);
        assert(JSON.stringify(labels)===JSON.stringify(["Branding","Social Accounts","AI Assistant","Automation","User Management","Security & Audit","General"]),"Settings tab order differs");
        await click("User Management");await has("Create staff account");
        await click("Security & Audit");await has("LOGIN_SUCCESS");await has("staff@example.test");
        await click("Automation");await has("Automation enabled");
        await until(()=>evaluate(`(()=>{const b=document.querySelector('[aria-label="Open profile menu"]');if(!b)return false;b.click();return true;})()`),"profile menu");
        await until(()=>evaluate(`(()=>{const e=[...document.querySelectorAll('[role="menuitem"]')].find(e=>e.textContent.trim()==="My Sessions");if(!e)return false;e.click();return true;})()`),"My Sessions profile link");
        await has("Current session");await has("Change password");
        assert(await evaluate("location.pathname==='/sessions'"),"Profile did not navigate to sessions");
    });
    await check("Removed migration entry is not discoverable through visible navigation search",async()=>{
        await visit("/dashboard");await has("Shared database records");
        // Open the *unfiltered* search with a real browser pointer interaction.
        // Positive controls prove that results are rendered before checking absence;
        // this avoids racing Chrome's focus/input state and empty-state copy.
        const labels=await until(async()=>{
            const state=await evaluate(`(()=>{const input=document.querySelector('input[aria-label="Search pages, posts and media"]');if(!input)return null;const options=[...document.querySelectorAll('[role="listbox"] [role="option"]')].map(e=>e.textContent.trim());if(options.includes("Dashboard")&&options.includes("Workflow Automation")&&options.includes("Audit Activity"))return {options,expanded:input.getAttribute("aria-expanded"),value:input.value};input.scrollIntoView({block:"nearest"});const r=input.getBoundingClientRect();return {expanded:input.getAttribute("aria-expanded"),value:input.value,x:r.left+r.width/2,y:r.top+r.height/2};})()`);
            if(!state)return false;
            if(state.options&&state.expanded==="true"&&state.value==="")return state.options;
            if(state.expanded!=="true"){
                await command("Input.dispatchMouseEvent",{type:"mousePressed",x:state.x,y:state.y,button:"left",clickCount:1});
                await command("Input.dispatchMouseEvent",{type:"mouseReleased",x:state.x,y:state.y,button:"left",clickCount:1});
            }
            return false;
        },"visible unfiltered navigation search with administrator controls");
        assert(!labels.includes("Import Browser Data"),"Migration entry is still searchable");
    });
    await check("Desktop and mobile app mount without page-level horizontal overflow",async()=>{
        await command("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false});
        for(const path of ["/dashboard","/create-content","/calendar","/media-library","/manage-posts","/approval-center","/analytics","/automation","/settings","/campaigns","/publishing-queue"]){
            await visit(path);await until(()=>evaluate("!!document.querySelector('main') && document.querySelector('main').innerText.length>10"),"mobile "+path);
            await sleep(300);
            const dimensions=await evaluate("({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})");
            assert(dimensions.scroll<=dimensions.viewport+4,"Horizontal overflow "+path+" "+JSON.stringify(dimensions));
        }
        await command("Emulation.clearDeviceMetricsOverride");
    });
    await check("Protected login screen and administrator routes",async()=>{
        await evaluate("sessionStorage.setItem('test-signedout','1');true");
        await visit("/users");await has("Welcome back");assert(!await evaluate("!!document.querySelector('main')"),"Protected layout visible while signed out");
        await evaluate("sessionStorage.removeItem('test-signedout');sessionStorage.setItem('test-role','STAFF');true");
        await command("Page.navigate",{url:origin+"/settings"});await has("AOSMM Dashboard");assert(!await evaluate("document.body.innerText.includes('User Management')||document.body.innerText.includes('Workflow Automation')"),"Staff admin menu visible");
        await command("Page.navigate",{url:origin+"/automation"});await has("AOSMM Dashboard");await until(()=>evaluate("location.pathname === '/dashboard'"),"staff automation redirect");
        await command("Page.navigate",{url:origin+"/audit"});await has("AOSMM Dashboard");await until(()=>evaluate("location.pathname === '/dashboard'"),"staff audit redirect");
        await visit("/sessions");await has("Current session");
        await evaluate("sessionStorage.removeItem('test-role');true");
        await visit("/users");await has("Create staff account");await has("Integration Administrator");
    });
    await check("Administrator sees browser migration scan",async()=>{await visit("/import-browser");await has("Scan browser records");await click("Scan browser records");await has("media records found.");});
    if(errors.length)failures.push("Uncaught browser errors: "+errors.join("\n"));
}catch(error){failures.push(error.stack||error.message);}
finally{
    try{if(ws?.readyState===WebSocket.OPEN){ws.send(JSON.stringify({id:++id,method:"Browser.close"}));await sleep(300);}ws?.close();}catch{}
    for(const {child} of children.reverse()){try{child.kill();}catch{}}
    await sleep(500);
    try{rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});}catch(e){console.warn("Temporary test profile cleanup:",e.message);}
}
if(failures.length){console.error("\nFAILED TESTS\n"+failures.join("\n"));for(const item of children)console.error(item.output.slice(-4000));process.exitCode=1;}
else console.log("\nAll navigation and Step 27 browser and workflow checks passed (disposable test profile).");
