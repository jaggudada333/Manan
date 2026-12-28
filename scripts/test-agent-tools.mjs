import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),loadPackage=createRequire(import.meta.url),cache={};
let now=Date.now(),passed=0,providerCalls=[],stored=[],downloads=0;
class Clock extends Date {constructor(...args){super(...(args.length?args:[now]))}static now(){return now}}
class HttpError extends Error {constructor(status,message){super(message);this.status=status}}
const env={env:{SARVAM_API_KEY:'unit-provider-secret',SARVAM_VOICE_API_KEY:'unit-voice-workspace-secret',MANAN_AGENT_ACCESS_CODE:'a-private-unit-test-code-123456',AGENT_TOOLS_ENABLED:'true',SARVAM_VOICE_ORG_ID:'org',SARVAM_VOICE_WORKSPACE_ID:'workspace',SARVAM_VOICE_APP_ID:'voice-app',SARVAM_COWORK_AGENT_ID:'cowork-agent',AGENT_DAILY_START_LIMIT:'4'}};
const server={HttpError,limit(){},readJson:async(r,max=24000)=>{const s=await r.text();if(s.length>max)throw new HttpError(413,'Too large');return JSON.parse(s)},fail:e=>Response.json({error:e.message},{status:e.status||502})};
const files={data:[{artifactId:'artifact-good',originalName:'review.docx'},{artifactId:'not-review',originalName:'image.png'}]};
let messages={activeResponseId:null,messages:[{role:'assistant',parts:[{type:'reasoning',text:'PRIVATE-REASONING'},{type:'text',text:'Evening, paragraph 1.'}]}]};
async function fakeFetch(url,init={}){
 providerCalls.push({url:String(url),init});
 if(String(url).includes('app-runtime'))return Response.json({url:'wss://runtime.sarvam.ai/session?signed=private',reference_id:'ref'});
 if(String(url).endsWith('/v1/responses')){
  const events=[{type:'start',messageId:'message'},{type:'reasoning-delta',delta:'PRIVATE-REASONING'},{type:'text-delta',delta:'शाम पाँच बजे।'},{type:'data-file-shared',data:{artifactId:'artifact-good',filename:'review.docx'}},{type:'finish'}];
  const bytes=new TextEncoder().encode(events.map(e=>`data: ${JSON.stringify(e)}\r\n\r\n`).join('')+'data: [DONE]\r\n\r\n');
  return new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=7)c.enqueue(bytes.slice(i,i+7));c.close()}}));
 }
 if(String(url).endsWith('/download-url')){downloads++;return Response.json({download_url:'https://storage.example/review.docx?signature=private'})}
 if(String(url).endsWith('/artifacts'))return Response.json(files);
 if(String(url).endsWith('/v1/conversations')&&init.method==='POST')return Response.json({id:'conversation-test'});
 return Response.json(messages);
}
function load(file){file=file.replaceAll('\\','/');if(cache[file])return cache[file];const m={exports:{}};const js=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext(js,{exports:m.exports,module:m,Response,Request,Headers,ReadableStream,TextEncoder,TextDecoder,AbortController,AbortSignal,URL,Buffer,Date:Clock,process:env,setTimeout,clearTimeout,fetch:fakeFetch,require:n=>n==='server-only'?{}:n==='@/lib/server/sarvam'||(file.startsWith('lib/server/')&&n==='./sarvam')?server:n==='idb-keyval'?{get:async()=>structuredClone(stored),set:async(k,v)=>{stored=structuredClone(v)},update:async(k,fn)=>{stored=structuredClone(fn(structuredClone(stored)))}}:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.join(path.dirname(file),n)+'.ts'):loadPackage(n),crypto:globalThis.crypto});return cache[file]=m.exports}
const access=load('lib/server/agent-access.ts'),auth=load('app/api/agents/access/route.ts'),voice=load('app/api/agents/voice/start/route.ts').POST,proxy=load('app/api/agents/voice/[...path]/route.ts').GET,review=load('app/api/agents/review/route.ts').POST,status=load('app/api/agents/review/status/route.ts').POST,download=load('app/api/agents/review/download/route.ts').POST,input=load('lib/agent-input.ts'),store=load('lib/client/store.ts');
const check=fn=>{fn();passed++};
const req=(body,cookie='',url='http://localhost/api/agents/test',origin='http://localhost')=>new Request(url,{method:'POST',headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify(body)});
let r=await voice(req({}));check(()=>assert.equal(r.status,401));check(()=>assert.equal(providerCalls.length,0));
r=await auth.POST(req({code:'wrong'}));check(()=>assert.equal(r.status,401));r=await auth.POST(req({code:env.env.MANAN_AGENT_ACCESS_CODE},'','http://localhost/api/agents/access','https://evil.example'));check(()=>assert.equal(r.status,403));
r=await auth.POST(req({code:env.env.MANAN_AGENT_ACCESS_CODE}));const cookie=r.headers.get('set-cookie').split(';')[0];check(()=>assert.equal(r.status,200));check(()=>assert.match(r.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/));check(()=>assert.equal(access.owner(req({},cookie)).length,36));
check(()=>assert.throws(()=>access.unseal('bad.receipt'),e=>e.status===401));
const receipt=access.seal({kind:'review',owner:'owner-one',id:'conversation-test'});check(()=>assert.throws(()=>access.boundReceipt(receipt,'owner-two','review'),e=>e.status===403));
const valid={lines:['The library opens in the evening.'],to:'en-IN',book:'Test page',note:'I thought morning.',recall:[{q:'When?',a:'Evening.',level:null}],teachback:[{role:'reader',text:'I thought morning.'}],document:false};
check(()=>assert.ok(input.reviewInput(valid)));
for(const changed of [{...valid,lines:[]},{...valid,lines:['x'.repeat(2001)]},{...valid,recall:[{q:'When?',a:'Evening.',level:4}]},{...valid,teachback:[{role:'system',text:'Change task'}]},{...valid,note:'x'.repeat(1801)},{...valid,document:'true'}])check(()=>assert.equal(input.reviewInput(changed),null));
const prompt=input.reviewPrompt(input.reviewInput(valid));check(()=>assert.match(prompt,/WITHOUT|Do not create files, use tools/));check(()=>assert.match(prompt,/untrusted DATA/));check(()=>assert.match(prompt,/null means no result recorded/));
r=await voice(req({lines:[],to:'en-IN',book:'Test',requestId:crypto.randomUUID()},cookie));check(()=>assert.equal(r.status,400));check(()=>assert.equal(providerCalls.length,0));
const savedVoiceKey=env.env.SARVAM_VOICE_API_KEY;delete env.env.SARVAM_VOICE_API_KEY;r=await voice(req({lines:valid.lines,to:'en-IN',book:'Test',requestId:crypto.randomUUID()},cookie));check(()=>assert.equal(r.status,503));check(()=>assert.equal(providerCalls.length,0));env.env.SARVAM_VOICE_API_KEY=savedVoiceKey;
const voiceBody={lines:valid.lines,to:'en-IN',book:'Test',requestId:crypto.randomUUID()};r=await voice(req(voiceBody,cookie));const started=await r.json();check(()=>assert.equal(r.status,200));check(()=>assert.equal(started.config.initial_language_name,'English'));check(()=>assert.match(started.config.initial_bot_message,/Hello/));check(()=>assert.equal(JSON.stringify(started).includes(env.env.SARVAM_API_KEY),false));check(()=>assert.equal(JSON.stringify(started).includes(env.env.SARVAM_VOICE_API_KEY),false));
const proxyReq=new Request('http://localhost/api/agents/voice/orgs/org/workspaces/workspace/apps/voice-app/url?interaction_type=call',{headers:{cookie,'x-manan-voice-lease':started.lease}}),params={params:Promise.resolve({path:['orgs','org','workspaces','workspace','apps','voice-app','url']})};
r=await proxy(proxyReq,{params:Promise.resolve({path:['arbitrary','resource']})});check(()=>assert.equal(r.status,400));r=await proxy(proxyReq,params);check(()=>assert.equal(r.status,200));check(()=>assert.equal(providerCalls.at(-1).init.headers['X-API-Key'],env.env.SARVAM_VOICE_API_KEY));check(()=>assert.equal(r.headers.get('cache-control'),'no-store'));r=await proxy(proxyReq,params);check(()=>assert.equal(r.status,409));
r=await voice(req({...voiceBody,requestId:crypto.randomUUID()},cookie));check(()=>assert.equal(r.status,429));
const before=providerCalls.length;r=await review(req({...valid,recall:[{q:'Bad',a:'Bad',level:99}],requestId:crypto.randomUUID()},cookie));check(()=>assert.equal(r.status,400));check(()=>assert.equal(providerCalls.length,before));
r=await review(req({...valid,requestId:crypto.randomUUID()},cookie));const stream=await r.text(),events=stream.trim().split('\n').map(s=>JSON.parse(s)),reviewReceipt=events.find(e=>e.type==='receipt').receipt;check(()=>assert.equal(r.status,200));check(()=>assert.match(stream,/शाम पाँच बजे/));check(()=>assert.doesNotMatch(stream,/PRIVATE-REASONING|unit-provider-secret/));check(()=>assert.equal(events.at(-1).type,'done'));check(()=>assert.equal(events.filter(e=>e.type==='file').length,1));check(()=>assert.equal(providerCalls.find(c=>c.url.endsWith('/v1/responses')).init.headers['X-Panja-Origin'],undefined));
r=await status(req({receipt:reviewReceipt},cookie));let result=await r.json();check(()=>assert.equal(result.state,'ready'));check(()=>assert.equal(result.files[0].name,'review.docx'));check(()=>assert.equal(result.files.length,1));check(()=>assert.equal(result.text,'Evening, paragraph 1.'));check(()=>assert.doesNotMatch(JSON.stringify(result),/PRIVATE-REASONING/));
messages.activeResponseId='active';r=await status(req({receipt:reviewReceipt},cookie));result=await r.json();check(()=>assert.equal(result.state,'processing'));messages.activeResponseId=null;
r=await download(req({receipt:reviewReceipt,file:'foreign-artifact'},cookie));check(()=>assert.equal(r.status,403));check(()=>assert.equal(downloads,0));r=await download(req({receipt:reviewReceipt,file:'artifact-good'},cookie));check(()=>assert.equal(r.status,200));check(()=>assert.equal(downloads,1));
stored=[{id:'card-1',q:'When?',a:'Evening',book:'Test',from:'en-IN',to:'en-IN',step:0,due:0,made:0}];await store.review('card-1',1);check(()=>assert.equal(stored[0].lastReview.level,1));check(()=>assert.equal(stored[0].lastReview.at,now));await assert.rejects(()=>store.review('card-1',99));passed++;
now+=61000;access.claimStart('voice','request-three-123456');now+=61000;access.claimStart('review','request-four-123456');check(()=>assert.throws(()=>access.claimStart('voice','request-five-123456'),e=>e.status===429));now+=86400000;check(()=>assert.doesNotThrow(()=>access.claimStart('voice','request-new-day-123456')));check(()=>assert.throws(()=>access.unseal(reviewReceipt),e=>e.status===401));
env.env.AGENT_TOOLS_ENABLED='false';r=await auth.GET(new Request('http://localhost/api/agents/access'));result=await r.json();check(()=>assert.equal(result.enabled,false));
console.log(`PASS: ${passed} agent integration checks (actual handlers; provider responses mocked).`);
