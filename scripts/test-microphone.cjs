/* eslint-disable @typescript-eslint/no-require-imports -- Standalone optional Playwright runner. */
const {chromium}=require(process.env.MANAN_PLAYWRIGHT||"playwright");
const assert=require("node:assert/strict");
const base=process.env.MANAN_TEST_URL||"http://localhost:3000";

async function resetMicCard(page){
  await page.evaluate(async()=>{
    await new Promise((resolve,reject)=>{
      const open=indexedDB.open("keyval-store");
      open.onsuccess=()=>{
        const db=open.result,tx=db.transaction("keyval","readwrite"),store=tx.objectStore("keyval");
        store.put([{
          id:"mic-card",q:"When do children visit?",a:"After school.",
          book:"Mic fixture",from:"mr-IN",to:"hi-IN",step:0,due:0,made:1710000000000
        }],"manan:cards");
        tx.oncomplete=()=>{db.close();resolve()};
        tx.onabort=()=>reject(tx.error);
      };
      open.onupgradeneeded=()=>{if(!open.result.objectStoreNames.contains("keyval"))open.result.createObjectStore("keyval")};
    });
  });
  await page.reload();
  await page.getByRole("button",{name:"Hold and answer out loud"}).waitFor({timeout:5000});
}

(async()=>{
  const browser=await chromium.launch({
    headless:true,
    ...(process.env.MANAN_CHROMIUM?{executablePath:process.env.MANAN_CHROMIUM}:{}),
  });
  const context=await browser.newContext({permissions:["microphone"],viewport:{width:1280,height:900}});
  const page=await context.newPage();
  const unexpected=[],errors=[],listenCalls=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(()=>{
    window.__mic={starts:0,stops:0,tracks:[],listenCalls:0,permissionDelay:0,resolvePermission:null};
    Object.defineProperty(document,"hidden",{configurable:true,get(){return window.__hidden||false}});
    Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{
    getUserMedia:()=>new Promise((resolve)=>{
        window.__mic.starts++;
        const finish=()=>{
          const track={ended:false,stop(){this.ended=true;window.__mic.stops++;}};
          window.__mic.tracks.push(track);
          resolve({getTracks:()=>[track],getAudioTracks:()=>[track]});
        };
        if(window.__permissionDelay){
          window.__resolvePermission=finish;
        }else finish();
      })
    }});
    class FakeMediaRecorder{
      static isTypeSupported(){return true}
      constructor(stream,options){this.stream=stream;this.mimeType=options?.mimeType||"audio/webm";this.state="inactive";this.chunks=[]}
      start(){this.state="recording"}
      stop(){this.state="inactive";if(this.ondataavailable)this.ondataavailable({data:new Blob(["mic"],{type:this.mimeType})});if(this.onstop)this.onstop()}
    }
    Object.defineProperty(window,"MediaRecorder",{configurable:true,value:FakeMediaRecorder});
  });
  await page.route("**/api/**",async r=>{
    const url=new URL(r.request().url()).pathname;
    if(url==="manan" )return r.abort();
    if(url==="/api/listen"){
      listenCalls.push(r.request().method());
      await r.fulfill({json:{text:"Children visit after school."}});
      return;
    }
    if(url==="/api/grade")return r.fulfill({json:{level:3}});
    if(url==="/api/agents/access")return r.fulfill({json:{enabled:false,unlocked:false}});
    unexpected.push(url);
    return r.fulfill({status:500,json:{error:"Unexpected test route"}});
  });
  await page.goto(base+"/recall");
  await page.evaluate(async()=>{
    await new Promise((resolve,reject)=>{
      const open=indexedDB.open("keyval-store");
      open.onsuccess=()=>{
        const db=open.result,tx=db.transaction("keyval","readwrite"),store=tx.objectStore("keyval");
        store.put([{
          id:"mic-card",
          q:"When do children visit?",
          a:"After school.",
          book:"Mic fixture",
          from:"mr-IN",
          to:"hi-IN",
          step:0,due:0,made:1710000000000
        }],"manan:cards");
        tx.oncomplete=()=>{db.close();resolve()};
        tx.onabort=()=>reject(tx.error);
      };
      open.onupgradeneeded=()=>{if(!open.result.objectStoreNames.contains("keyval"))open.result.createObjectStore("keyval")};
    });
  });
  await resetMicCard(page);
  // This control changes its accessible name while recording. Keep a unique, state-independent target.
  const hold=page.locator("button[aria-pressed]");
  assert.equal(await hold.count(),1,"Recall must have exactly one recording control");
  const harness=await page.evaluate(()=>({mic:!!window.__mic,mediaDevices:!!navigator.mediaDevices,recorder:!!window.MediaRecorder}));
  assert.equal(harness.mic,true,`fake microphone harness missing: ${JSON.stringify(harness)}`);

  await hold.focus();
  await page.keyboard.down(" ");
  await page.waitForTimeout(650);
  await page.keyboard.up(" ");
  await page.waitForTimeout(700);
  const pointerMic=await page.evaluate(()=>({starts:window.__mic.starts,stops:window.__mic.stops,tracks:window.__mic.tracks.map(t=>t.ended)}));
  assert.equal(listenCalls.length,1,`normal Space submission should happen once; mic=${JSON.stringify(pointerMic)}`);

  await resetMicCard(page);
  const holdReset=page.getByRole("button",{name:"Hold and answer out loud"});
  await holdReset.focus();
  await page.keyboard.down(" ");
  await page.waitForTimeout(200);
  await page.keyboard.press("Tab");
  await page.keyboard.up(" ");
  await page.waitForTimeout(400);
  assert.equal(listenCalls.length,1,"Space Tab release must cancel");
  assert.equal(await page.evaluate(()=>window.__mic.tracks.at(-1)?.ended),true);

  await hold.focus();
  await page.keyboard.down("Enter");
  await page.waitForTimeout(650);
  await page.keyboard.up("Enter");
  await page.waitForTimeout(700);
  assert.equal(listenCalls.length,2,"normal Enter completion should submit once");

  await resetMicCard(page);
  const holdRepeated=page.getByRole("button",{name:"Hold and answer out loud"});
  await holdRepeated.focus();
  await page.keyboard.down(" ");
  await page.keyboard.down(" ");
  await page.keyboard.up(" ");
  await page.waitForTimeout(300);
  assert.equal(listenCalls.length,2,"repeat keydown must not duplicate");

  await hold.focus();
  await page.keyboard.down(" ");
  await page.waitForTimeout(100);
  await page.evaluate(()=>{window.__hidden=true;document.dispatchEvent(new Event("visibilitychange"))});
  await page.keyboard.up(" ");
  await page.waitForTimeout(300);
  assert.equal(listenCalls.length,2,"visibility change must cancel");

  await page.evaluate(()=>{window.__hidden=false;window.__permissionDelay=1});
  await hold.dispatchEvent("pointerdown",{pointerId:3,pointerType:"mouse",isPrimary:true});
  await page.waitForTimeout(100);
  await hold.dispatchEvent("pointercancel",{pointerId:3,pointerType:"mouse",isPrimary:true});
  await page.evaluate(()=>window.__resolvePermission&&window.__resolvePermission());
  await page.waitForTimeout(300);
  assert.equal(listenCalls.length,2,"permission resolving after cancellation must not submit");

  await page.evaluate(()=>{window.__permissionDelay=0;window.__resolvePermission=null});
  await hold.dispatchEvent("pointerdown",{pointerId:4,pointerType:"mouse",isPrimary:true});
  await page.waitForTimeout(100);
  await hold.dispatchEvent("pointercancel",{pointerId:4,pointerType:"mouse",isPrimary:true});
  await page.waitForTimeout(300);
  assert.equal(listenCalls.length,2,"pointer cancellation must not submit");

  const mic=await page.evaluate(()=>({starts:window.__mic.starts,stops:window.__mic.stops,tracks:window.__mic.tracks.map(t=>t.ended)}));
  assert.equal(mic.tracks.every(Boolean),true,"all test tracks must end");
  assert.deepEqual(unexpected,[]);
  assert.deepEqual(errors,[]);
  await browser.close();
  console.log("PASS: Space/Enter submission; repeat-key, blur, visibility, delayed-permission and pointer cancellation; exactly-once submission.");
})().catch(e=>{console.error("FAIL:",e);process.exit(1)});
