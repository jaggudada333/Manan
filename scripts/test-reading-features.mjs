import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const loadPackage=createRequire(import.meta.url);
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');let guideResult,dictateResult,calls=0,last;
class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
const sdk={chat:{completionsV2:async x=>{calls++;last=x;return{choices:[{finish_reason:'stop',message:{content:JSON.stringify(guideResult)}}]}}},dictate:{transcribe:async x=>{calls++;last=x;return dictateResult}}};
const server={HttpError,limit(){},readJson:r=>r.json(),sarvam:()=>sdk,fail:e=>Response.json({error:e.message},{status:e.status||502})};
function load(file){const m={exports:{}};const js=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext(js,{module:m,exports:m.exports,Response,File,FormData,require:n=>n==='@/lib/server/sarvam'?server:n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.join(path.dirname(file),n)+'.ts'):loadPackage(n)});return m.exports}
const {readingGuide,pageLines}=load('lib/reading-guide.ts'),guide=load('app/api/guide/route.ts').POST,reflection=load('app/api/reflection/route.ts').POST;
const lines=['Children come after school.'];const valid={ideas:[{idea:'School precedes the visit.',paragraph:1,quote:'after school'}],recall:{q:'When do they come?',a:'After school.',paragraph:1,quote:'Children come after school.'}};
let passed=0;function check(fn){fn();passed++}
async function post(body){return guide(new Request('http://localhost',{method:'POST',body:JSON.stringify(body)}))}
async function audio(lang='hi-IN',duration='1000'){const f=new FormData();f.append('audio',new File([new Uint8Array(1000)],'note.webm',{type:'audio/webm'}));f.append('lang',lang);f.append('duration',duration);return reflection(new Request('http://localhost',{method:'POST',body:f}))}
(async()=>{
 check(()=>assert.equal(pageLines([{}]),null));check(()=>assert.equal(pageLines(['x'.repeat(2001)]),null));check(()=>assert.ok(readingGuide(valid,lines)));
 for(const value of [null,{}, {...valid,ideas:[{idea:'Invented',paragraph:2,quote:'after school'}]}, {...valid,recall:{...valid.recall,quote:'never on this page'}},{...valid,recall:{...valid.recall,a:'...'}}])check(()=>assert.equal(readingGuide(value,lines),null));
 guideResult=valid;let r=await post({lines,to:'hi-IN',note:'I think this means learning together.'});check(()=>assert.equal(r.status,200));check(()=>assert.equal(last.model,'gemma4'));check(()=>assert.match(last.messages[1].content,/learning together/));
 guideResult={...valid,recall:{...valid.recall,quote:'not in the source'}};r=await post({lines,to:'hi-IN'});check(()=>assert.equal(r.status,502));
 const before=calls;r=await post({lines:[],to:'hi-IN'});check(()=>assert.equal(r.status,400));check(()=>assert.equal(calls,before));
 dictateResult={text:'My reflection.',transcript:'Um my reflection.',degraded:null};r=await audio('od-IN');check(()=>assert.equal(r.status,200));check(()=>assert.equal(last.language_code,'or-IN'));check(()=>assert.equal(last.style.preset,'clean'));
 dictateResult={text:'Raw words',transcript:'Raw words',degraded:'timeout'};r=await audio();const data=await r.json();check(()=>assert.equal(data.degraded,'timeout'));
 dictateResult={text:'',transcript:'',degraded:null};r=await audio();check(()=>assert.equal(r.status,422));r=await audio('hi-IN','31000');check(()=>assert.equal(r.status,400));
 console.log(`PASS: ${passed} reading-feature checks (real handlers; provider responses mocked).`);
})().catch(e=>{console.error(e);process.exit(1)});
