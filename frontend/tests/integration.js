/** Run actual application modules against real IndexedDB in a disposable browser.
 * Never run against the user's normal AOSMM browser origin/profile.
 */
// Existing local workflow regression uses a deliberately injected test-only decision service.
import { createPostStore } from "../src/stores/usePostStore";
const usePostStore=createPostStore(async posts=>posts.map((p)=>({id:"test-"+p.id,fingerprint:"test-fingerprint"})));
import {createLocalMediaStore} from "../src/stores/useMediaLibraryStore";
const useMediaLibraryStore=createLocalMediaStore();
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
import { PLATFORM_IDS } from "../src/constants/platforms";
import { createContentSchema } from "../src/schemas/createContentSchema";
import { batchSlots,campaignGroups,queueState } from "../src/utils/planning";
import { platformCaption } from "../src/utils/platformUtils";
import { calendarStatistics } from "../src/utils/calendarStatistics";
import { listTemplates,storeTemplate,removeTemplate } from "../src/utils/planningLibrary";
import { socialRows,totalMetric,engagementRate,platformUrl,followerHistories,postingTimes } from "../src/utils/socialInsights";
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
    await check("Provider-confirmed receipt overrides only the visible workflow status",async()=>{
        const original=(await readPosts()).find(p=>p.id===fixture.scheduledId);
        const published={...original,displayStatus:"published"};
        assert(published.status==="scheduled","Workflow changed");
        assert(dashboardMetrics([published]).find(m=>m.id==="published").value===1,"Receipt not counted");
        assert(dashboardMetrics([published]).find(m=>m.id==="scheduled").value===0,"Receipt double counted");
        assert(plannerRecords([published])[0].status==="published","Planner ignored receipt");
        assert(calendarEvents([published])[0].extendedProps.status==="published","Calendar ignored receipt");
        assert(filterCalendarPosts([published],{...DEFAULT_FILTERS,status:"published"}).length===1,"Published filter ignored receipt");
        assert(summarize([published],"","","all").statuses.find(x=>x.name==="Published").value===1,"Analytics ignored receipt");
        assert(recordNotices([published],{reminders:true}).length===0,"Published post still has schedule reminder");
        assert(dashboardMetrics([{...published,displayStatus:"partiallyPublished"}]).find(m=>m.id==="published").value===0,"Partial post counted as fully published");
    });
    await check("After-approval content remains local and is not published",async()=>{
        const p=await store().save({...base,title:"After approval only",scheduleMode:"afterApproval",scheduleDate:"",scheduleTime:""},"pendingApproval");
        await store().mutate([p],"approve");
        assert(current(p.id).status==="approved"&&current(p.id).scheduledAt===null,"After approval status incorrect");
        await reject(()=>store().mutate([current(p.id)],"publish"),"Local publishing unexpectedly allowed");
    });
    await check("Five platforms, text posts, caption overrides and local preflight",async()=>{
        assert(PLATFORM_IDS.length===5&&planningAccounts(useSettingsStore.getState().values).length===5,"Registry not synchronized");
        assert(createContentSchema.safeParse({...base,platforms:["threads","x"],media:[]}).success,"Text-only platform posts rejected");
        assert(!createContentSchema.safeParse({...base,platforms:["x"],caption:"a".repeat(281)}).success,"Long X caption accepted");
        const values={...base,platforms:["threads","x"],caption:"a".repeat(501),platformCaptions:{threads:"Short Threads",x:"Short X"}};
        assert(createContentSchema.safeParse(values).success&&platformCaption(values,"x")==="Short X","Override not validated");
        assert(!createContentSchema.safeParse({...base,platforms:["threads"],contentType:"story"}).success,"Unsupported story accepted");
        assert(!createContentSchema.safeParse({...base,platforms:["x"],media:[],caption:""}).success,"Empty X post accepted");
        const p=await store().save({...values,title:"Five channel campaign",campaign:"Dubai winter"},"pendingApproval");
        fixture.campaignPost=p.id;
        assert(current(p.id).values.platformCaptions.x==="Short X"&&current(p.id).values.campaign==="Dubai winter","New fields stripped");
        assert(campaignGroups(store().posts).find(g=>g.name==="Dubai winter").pending===1,"Campaign counts wrong");
        assert(calendarStatistics(calendarEvents(store().posts),future.slice(0,7)).data.find(x=>x.id==="threads").count>=1,"Calendar placements missing");
    });
    await check("Expiration rejects submission, approval and rescheduling",async()=>{
        await reject(()=>store().save({...base,expiresOn:today},"pendingApproval"),"Schedule after expiry accepted");
        const draft=await store().save({...base,title:"Expiry guarded",expiresOn:future},"pendingApproval");
        await reject(()=>store().reschedule(draft,future2,"10:00"),"Expired reschedule accepted");
        await store().mutate([draft],"approve");
        assert(current(draft.id).status==="scheduled","Valid expiration rejected");
        assert(queueState({...current(draft.id),values:{...draft.values,expiresOn:"2000-01-01"}},false).includes("expired"),"Queue did not block expired promotion");
    });
    await check("Batch schedule uses Dubai time and invalid batches commit nothing",async()=>{
        const p=current(fixture.campaignPost);
        const draft=await store().save({...base,title:"Bulk draft"},"draft");
        const slots=batchSlots(future2,"23:45",2,30);
        assert(slots[1].scheduleDate!==slots[0].scheduleDate&&slots[1].scheduleTime==="00:15","Dubai day rollover wrong");
        await reject(()=>store().mutate([p,draft],"bulkSchedule",{slots:{[p.id]:slots[0]}}),"Missing slot accepted");
        await store().load();assert(current(p.id).scheduledAt===p.scheduledAt,"Partial batch committed");
        await store().mutate([p,draft],"bulkSchedule",{slots:{[p.id]:slots[0],[draft.id]:slots[1]}});
        assert(current(p.id).status==="pendingApproval"&&current(draft.id).status==="draft","Batch bypassed approval");
        assert(current(draft.id).scheduledAt===slots[1].scheduledAt,"Batch schedule not persisted");
    });
    await check("Repeat drafts are atomic, independent and duplicate-safe",async()=>{
        const p=current(fixture.campaignPost);
        const repeats=await store().repeat(p,future2,"09:00",3,1440);
        assert(repeats.length===3&&repeats.every(r=>r.status==="draft"&&!r.approvalHistory.length&&r.values.platformCaptions.x==="Short X"),"Repeat inherited approval or lost content");
        const total=store().posts.length;
        await reject(()=>store().repeat(p,future2,"09:00",3,1440),"Duplicate recurrence accepted");
        await store().load();assert(store().posts.length===total,"Repeat failed atomically");
        assert(current(p.id).updatedAt===p.updatedAt,"Source was changed");
    });
    await check("Reusable caption and hashtag templates persist separately",async()=>{
        const caption=storeTemplate("Seasonal offer","Book your trip today","caption");
        const tags=storeTemplate("Travel tags","#Dubai #Travel","hashtags");
        assert(listTemplates().some(r=>r.id===caption.id)&&listTemplates().some(r=>r.id===tags.id),"Template not persisted");
        await reject(()=>storeTemplate("Invalid","not a hashtag","hashtags"),"Invalid hashtag accepted");
        removeTemplate(caption.id);assert(!listTemplates().some(r=>r.id===caption.id),"Template not deleted");
    });
    await check("Social read model never fabricates engagement and preserves missing values",async()=>{
        assert(socialRows(store().posts).length===0&&totalMetric([],"likes")===null,"Mock stats appeared");
        // This in-memory fixture tests normalization only, never saved in user records.
        const sample={...base,platforms:["threads"]};
        const now=new Date().toISOString();
        const post={status:"published",id:"normalize-only",values:sample,socialInsights:[{source:"official-api",platform:"threads",externalPostId:"abc",measuredAt:now,metrics:{likes:0,comments:2,shares:1,reach:100},url:"https://www.threads.com/example",comments:[{id:"1",text:"Price?",username:"test",createdAt:now}]}]};
        const [row]=socialRows([post]);
        assert(row.metrics.likes===0&&row.metrics.views===null&&row.rate===3&&row.comments.length===1,"Metric normalization wrong");
        assert(socialRows([{...post,status:"draft"}]).length===0&&platformUrl("https://threads.com.evil.test","threads")==="","Unverified record or unsafe URL accepted");
        assert(engagementRate({likes:1,comments:1,shares:null,reach:100})===null,"Incomplete rate calculated");
        const history=followerHistories([{source:"official-api",platform:"threads",accountId:"account",measuredAt:"2026-01-01T00:00:00Z",followers:10},{source:"official-api",platform:"threads",accountId:"account",measuredAt:"2026-01-02T00:00:00Z",followers:13}]);
        assert(history[0].current===13&&history[0].change===3&&history[0].points.length===2,"Follower trend incorrect");
        assert(postingTimes([{...row,publishedAt:"2026-01-01T06:00:00Z"}],"threads").length===0,"Insufficient sample produced suggestion");
    });
    await check("Pause preference and five-account settings round trip",async()=>{
        const settings=useSettingsStore.getState();
        settings.save({...settings.values,threads:"@integration-threads",x:"@integration-x",publishingPaused:true,analyticsInterval:"24 hours"});
        settings.reload();const values=useSettingsStore.getState().values;
        assert(values.threads==="@integration-threads"&&values.x==="@integration-x"&&values.publishingPaused&&values.analyticsInterval==="24 hours","New preferences lost");
        assert(queueState({status:"approved",values:{platforms:["facebook"]}},values.publishingPaused).includes("Paused"),"Pause not reflected");
        settings.save({...values,publishingPaused:false});
    });
} catch(error) {
    results.push({name:"Test preflight",ok:false,error:String(error.stack||error)});
} finally {
    window.__AOSMM_TEST_RESULTS__={results,fixture};
    document.title = results.every(r=>r.ok) ? "PASS" : "FAIL";
}
