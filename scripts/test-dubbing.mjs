import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),loadPackage=createRequire(import.meta.url),cache={};
class HttpError extends Error {constructor(status,message){super(message);this.status=status}}
let created,started=0,calls=0,uploaded,uploadCode=201,providerFailure=false;
let live={status:'completed',progress:100},exports=[];
const sdk={dubbing:{create:async body=>{calls++;created=body;if(providerFailure)throw Error('private signed URL');return {data:{job_id:'dub_test-123',upload_url:'https://saas-prod-studio-app.s3.amazonaws.com/upload?secret=signed',processing_started:false}}},start:async()=>{started++;return{}},getLiveStatus:async()=>{calls++;return{data:live}},getExportStatus:async()=>({data:{exports}})}};
const server={HttpError,limit(){},readJson:async r=>{const s=await r.text();if(s.length>2000)throw new HttpError(413,'Large');return JSON.parse(s)},sarvam:()=>sdk,fail:e=>Response.json({error:e.message},{status:e.status||502})};
const env={env:{SARVAM_API_KEY:'unit-test-key'}};
function load(file){file=file.replaceAll('\\','/');if(cache[file])return cache[file];const m={exports:{}};const js=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext(js,{module:m,exports:m.exports,Response,File,FormData,Buffer,Uint8Array,DataView,URL,AbortSignal,process:env,fetch:async(url,options)=>{uploaded={url,options};return new Response(null,{status:uploadCode})},require:n=>n==='server-only'?{}:n==='@/lib/server/sarvam'||(file==='lib/server/dubbing.ts'&&n==='./sarvam')?server:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.join(path.dirname(file),n)+'.ts'):loadPackage(n)});return cache[file]=m.exports}
const helper=load('lib/server/dubbing.ts'),create=load('app/api/dub/route.ts').POST,status=load('app/api/dub/status/route.ts').POST;
let passed=0;function check(fn){fn();passed++}
function wav(seconds=2){const b=Buffer.alloc(44+seconds*32000);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);return b}
async function post(bytes=wav(),from='hi-IN',to='mr-IN',type='audio/wav'){const form=new FormData();form.append('audio',new File([bytes],'note.wav',{type}));form.append('from',from);form.append('to',to);return create(new Request('http://localhost',{method:'POST',body:form}))}
async function poll(receipt){return status(new Request('http://localhost',{method:'POST',body:JSON.stringify({receipt})}))}
check(()=>helper.validateReflectionWav(wav()));
for(const bytes of [wav(0),wav(27),Buffer.from('not audio'),(()=>{const b=wav();b.writeUInt32LE(999,40);return b})()])check(()=>assert.throws(()=>helper.validateReflectionWav(bytes)));
check(()=>assert.equal(helper.dubbingLanguage('od-IN'),'or-IN'));
for(const url of ['http://saas-prod-studio-app.s3.amazonaws.com/a','https://evil.example/upload','https://saas-prod-studio-app.s3.amazonaws.com.evil.example/a','https://user:pass@saas-prod-studio-app.s3.amazonaws.com/a'])check(()=>assert.throws(()=>helper.uploadDestination(url)));
check(()=>assert.equal(helper.downloadLink('javascript:alert(1)'),null));
const receipt=helper.jobReceipt('dub_test-123','mr-IN');check(()=>assert.equal(helper.readReceipt(receipt).id,'dub_test-123'));
check(()=>assert.throws(()=>helper.readReceipt(receipt+'x')));
const expired=Buffer.from(JSON.stringify({id:'dub_test-123',to:'mr-IN',exp:1})).toString('base64url'),sig=createHmac('sha256','unit-test-key').update(`manan:dubbing:v1:${expired}`).digest('base64url');check(()=>assert.throws(()=>helper.readReceipt(`${expired}.${sig}`),e=>e.status===410));
let r=await post();const body=await r.json();check(()=>assert.equal(r.status,200));check(()=>assert.ok(body.receipt));check(()=>assert.equal(started,1));check(()=>assert.equal(created.voice_cloning,false));check(()=>assert.equal(created.editor_flow,false));check(()=>assert.equal(created.num_speakers,1));check(()=>assert.equal(created.voice_id,'ishita'));check(()=>assert.deepEqual(Array.from(created.export_options),['audio','srt']));check(()=>assert.equal(uploaded.options.headers['api-subscription-key'],undefined));check(()=>assert.equal(uploaded.options.redirect,'error'));
await post(wav(),'od-IN','hi-IN');check(()=>assert.equal(created.src_lang,'or-IN'));
const before=calls;r=await post(wav(),'hi-IN','hi-IN');check(()=>assert.equal(r.status,400));r=await post(wav(),'zz-IN');check(()=>assert.equal(r.status,400));r=await post(wav(),'hi-IN','mr-IN','audio/webm');check(()=>assert.equal(r.status,400));check(()=>assert.equal(calls,before));
uploadCode=500;const startBefore=started;r=await post();check(()=>assert.equal(r.status,502));check(()=>assert.equal(started,startBefore));uploadCode=201;
providerFailure=true;r=await post();check(()=>assert.equal(r.status,502));const failureBody=await r.json();check(()=>assert.doesNotMatch(JSON.stringify(failureBody),/private signed URL/));providerFailure=false;
r=await poll(body.receipt);let polled=await r.json();check(()=>assert.equal(polled.state,'processing'));
exports=[{export_type:'audio',target_language:'mr-IN',status:'completed',is_stale:false,download_url:'https://example.com/audio'},{export_type:'srt',target_language:'mr-IN',status:'in_progress',is_stale:false,download_url:'https://example.com/sub'}];
r=await poll(body.receipt);let data=await r.json();check(()=>assert.equal(data.state,'processing'));check(()=>assert.equal(data.subtitles,null));
exports[1].status='completed';r=await poll(body.receipt);data=await r.json();check(()=>assert.equal(data.state,'ready'));check(()=>assert.ok(data.audio&&data.subtitles));check(()=>assert.equal(r.headers.get('cache-control'),'no-store'));
exports[0].is_stale=true;r=await poll(body.receipt);polled=await r.json();check(()=>assert.equal(polled.state,'processing'));exports[0].is_stale=false;
exports[0].target_language='ta-IN';r=await poll(body.receipt);polled=await r.json();check(()=>assert.equal(polled.audio,null));
live={status:'failed',progress:10};exports=[];r=await poll(body.receipt);polled=await r.json();check(()=>assert.equal(polled.state,'failed'));
const n=calls;r=await poll('invalid');check(()=>assert.equal(r.status,403));check(()=>assert.equal(calls,n));
console.log(`PASS: ${passed} dubbing checks (real route handlers, mocked provider and upload).`);
