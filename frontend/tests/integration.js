/** Run actual application modules against real IndexedDB in a disposable browser.
 * Never run against the user's normal AOSMM browser origin/profile.
 */
import usePostStore from "../src/stores/usePostStore";
import useMediaLibraryStore from "../src/stores/useMediaLibraryStore";
import useSettingsStore from "../src/stores/useSettingsStore";
import { DEFAULT_CONTENT_FORM_VALUES } from "../src/constants/contentForm";
import { readPosts, writePost } from "../src/utils/postDatabase";
import { readMedia } from "../src/utils/mediaDatabase";
import { getFileKey } from "../src/utils/mediaUtils";
import { scheduleInstant, dubaiToday } from "../src/utils/scheduleUtils";
import { summarize, csv } from "../src/utils/analytics";
import { plannerRecords, dashboardMetrics, timelineRecords, recordNotices } from "../src/utils/dashboardRecords";
import { planningAccounts } from "../src/utils/accountConfiguration";
import { calendarEvents } from "../src/utils/calendarEvents";
import { filterCalendarPosts, DEFAULT_FILTERS } from "../src/utils/calendarFilters";

// Gate the harness to a runner-created Vite mode, random token, and an empty database.
const token = new URLSearchParams(location.search).get("token");
if (import.meta.env.MODE !== "integration-test" || !token || token !== import.meta.env.VITE_AOSMM_TEST_TOKEN) {
    throw new Error("Integration tests may only run from the isolated npm test runner.");
}
const results = [];
const fixture = {};
const store = () => usePostStore.getState();
const current = id => store().posts.find(p=>p.id===id);
const assert = (condition,message) => {if(!condition) throw new Error(message);};
async function reject(operation, message) {
    let thrown = false;
    try { await operation(); } catch { thrown = true; }
    assert(thrown,message);
}
async function check(name, operation) {
    try { await operation(); results.push({name,ok:true}); }
    catch(error) { results.push({name,ok:false,error:String(error.stack||error)}); }
    document.getElementById("results").textContent = JSON.stringify(results,null,2);
}
const today = dubaiToday();
const future = dubaiToday(Date.now()+86400000);
const future2 = dubaiToday(Date.now()+2*86400000);
const png = new File([Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII="),c=>c.charCodeAt(0))],"integration-flyer.png",{type:"image/png",lastModified:1610000000000});
const base = {...DEFAULT_CONTENT_FORM_VALUES,title:"Integration test promotion",caption:"A real saved test caption.",media:[png],platforms:["facebook","instagram"],scheduleMode:"later",scheduleDate:future,scheduleTime:"10:00"};
try {
    // Abort before any writes if a non-disposable origin/profile was used.
    await store().load();
    await useMediaLibraryStore.getState().hydrate();
    if (store().posts.length || useMediaLibraryStore.getState().records.length || localStorage.getItem("aosmm.settings.v1")) throw new Error("Refusing to test against existing saved records or preferences.");
    await check("Existing empty databases hydrate without demo records",async()=>{
        await store().load();
        await useMediaLibraryStore.getState().hydrate();
        assert(store().posts.length===0,"Expected empty disposable post DB");
        assert(useMediaLibraryStore.getState().records.length===0,"Expected empty disposable media DB");
        assert(dashboardMetrics([]).every(m=>m.value===0),"Dashboard manufactured counts");
    });
    await check("Settings round trip, actual account identifiers and no authentication claims",async()=>{
        const settings=useSettingsStore.getState();
        const saved=settings.save({...settings.values,companyName:"Integration Travel",facebook:"@integration-fb",calendarView:"month",dateFormat:"YYYY-MM-DD",hashtags:false});
        settings.reload();
        assert(useSettingsStore.getState().values.facebook===saved.facebook,"Preferences did not persist");
        assert(planningAccounts(saved)[0].status==="Configured locally","Account incorrectly presented");
        assert(planningAccounts(saved).every(a=>a.status!=="Connected"),"Fake login");
        await reject(()=>settings.save({...saved,website:"https://user:password@example.com"}),"Credential-bearing URL accepted");
    });
    await check("Media upload, deduplication, persistent rename and File identity",async()=>{
        const media=useMediaLibraryStore.getState();
        await media.addFiles([png,png]); await media.addFiles([png]); await media.hydrate();
        const records=await readMedia();
        assert(records.length===1,"Duplicate file inserted");
        fixture.mediaId=getFileKey(png);
        await media.editRecords([fixture.mediaId],"Renamed integration flyer");
        const [record]=await readMedia();
        assert(record.displayName==="Renamed integration flyer"&&record.name===png.name&&record.file.size===png.size,"Rename altered original");
    });
    await check("Existing record survives load, draft save and stale draft protection",async()=>{
        const legacy={id:"legacy-saved",status:"published",values:{...base,title:"Legacy saved publication"},createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),scheduledAt:null};
        await writePost(legacy); await store().load();
        assert(current(legacy.id).values.title===legacy.values.title,"Existing data lost");
        const draft=await store().save({...base,title:"Integration draft"},"draft");
        fixture.draftId=draft.id;
        const edited=await store().save({...draft.values,caption:"Edited draft"},"draft",draft);
        assert(edited.createdAt===draft.createdAt&&edited.id===draft.id,"Draft identity changed");
        await reject(()=>store().save(draft.values,"draft",draft),"Stale save overwrote newer draft");
        await reject(()=>store().save(base,"approved"),"Creation bypassed approval");
        await reject(()=>store().save(base,"published"),"Creation published directly");
        await reject(()=>store().save({...base,title:""},"pendingApproval"),"Invalid submission accepted");
    });
    await check("Manual approval, editing and rescheduling require new approval",async()=>{
        const draft=current(fixture.draftId);
        const pending=await store().save(draft.values,"pendingApproval",draft);
        assert(pending.status==="pendingApproval"&&pending.approvalHistory.at(-1).action==="submit","Submission incorrectly granted approval");
        await store().mutate([pending],"approve");
        let post=current(pending.id);
        assert(post.status==="scheduled"&&post.approvalHistory.at(-1).action==="approve","Manual decision not persisted");
        assert(post.scheduledAt===new Date(scheduleInstant(future,"10:00")).toISOString(),"Wrong schedule instant");
        await reject(()=>store().save(base,"draft",pending),"Stale draft overwrote approval");
        await store().mutate([post],"edit",{caption:"Approval must be renewed"});
        post=current(post.id); assert(post.status==="pendingApproval","Edit retained approval");
        await store().mutate([post],"approve");
        post=current(post.id);
        await store().reschedule(post,future2,"11:00");
        post=current(post.id); assert(post.status==="pendingApproval","Reschedule retained approval");
        assert(post.scheduledAt===new Date(scheduleInstant(future2,"11:00")).toISOString(),"Wrong reschedule");
        await reject(()=>store().mutate([post],"reject",{rejectionReason:" "}),"Blank rejection accepted");
        await store().mutate([post],"reject",{rejectionReason:"Review wording"});
        post=current(post.id); assert(post.status==="rejected"&&post.approvalHistory.at(-1).reason==="Review wording","Rejection not saved");
        await store().mutate([post],"submit");
        post=current(post.id); assert(post.status==="pendingApproval","Resubmit bypassed approval");
        await store().mutate([post],"approve");
        fixture.scheduledId=post.id;
        fixture.scheduledDate=future2;
    });
    await check("Atomic batches, protected publication and deleted drafts",async()=>{
        const first=await store().save({...base,title:"Batch pending"},"pendingApproval");
        const second=await store().save({...base,title:"Batch draft"},"draft");
        await reject(()=>store().mutate([first,second],"approve"),"Mixed invalid batch succeeded");
        await store().load();
        assert(current(first.id).status==="pendingApproval"&&current(second.id).status==="draft","Batch partially committed");
        await store().mutate([second],"delete");
        await reject(()=>store().save(second.values,"draft",second),"Deleted draft was recreated");
        await reject(()=>store().mutate([current("legacy-saved")],"delete"),"Published legacy data was deleted");
        fixture.pendingId=first.id;
        fixture.newDraftId=(await store().save({...base,title:"Dashboard draft record"},"draft")).id;
    });
    await check("Dashboard, calendar, analytics and notification projections agree",async()=>{
        const posts=await readPosts();
        const planner=plannerRecords(posts);
        assert(dashboardMetrics(posts).find(m=>m.id==="scheduled").value===1,"Wrong scheduled count");
        assert(dashboardMetrics(posts).find(m=>m.id==="published").value===1,"Wrong published count");
        const event=calendarEvents(posts).find(e=>e.id===fixture.scheduledId);
        assert(event.start.slice(0,16)===future2+"T11:00","Calendar shifted incorrectly");
        assert(planner.find(p=>p.id===fixture.scheduledId).time==="11:00","Planner shifted incorrectly");
        assert(timelineRecords([{...planner[0],date:today}],Date.now()).length===1,"Wrong Dubai daily timeline");
        assert(filterCalendarPosts(posts,{...DEFAULT_FILTERS,status:"scheduled"}).length===1,"Calendar filter mismatch");
        const report=summarize(posts,"","","all");
        assert(report.rows.length===posts.length&&report.approved===3&&report.rejected===1,"Analytics mismatch");
        assert(csv([["=1+1",'a"b']]).includes("'=1+1")&&csv([['a"b']]).includes('a""b'),"Unsafe CSV escaping");
        assert(recordNotices(posts,useSettingsStore.getState().values).some(n=>n.path.includes(fixture.pendingId)),"Missing pending notification");
        assert(recordNotices(posts,{approvalAlerts:false,reminders:false,failureAlerts:false}).length===0,"Notification preferences ignored");
        assert(posts.find(p=>p.id===fixture.scheduledId).values.media[0] instanceof File,"Saved file lost");
    });
    await check("After-approval content remains local and is not published",async()=>{
        const p=await store().save({...base,title:"After approval only",scheduleMode:"afterApproval",scheduleDate:"",scheduleTime:""},"pendingApproval");
        await store().mutate([p],"approve");
        assert(current(p.id).status==="approved"&&current(p.id).scheduledAt===null,"After approval status incorrect");
        await reject(()=>store().mutate([current(p.id)],"publish"),"Local publishing unexpectedly allowed");
    });
} catch(error) {
    results.push({name:"Test preflight",ok:false,error:String(error.stack||error)});
} finally {
    window.__AOSMM_TEST_RESULTS__={results,fixture};
    document.title = results.every(r=>r.ok) ? "PASS" : "FAIL";
}
