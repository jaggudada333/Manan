import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import {createRequire} from 'node:module';
const req=createRequire(import.meta.url),db=new Map();let writes=Promise.resolve();
const idb={get:async k=>structuredClone(db.get(k)),set:async(k,v)=>{db.set(k,structuredClone(v))},del:async k=>{db.delete(k)},keys:async()=>Array.from(db.keys()),entries:async()=>Array.from(db.entries()).map(([k,v])=>[k,structuredClone(v)]),update:(k,fn)=>{const job=writes.then(()=>{const next=fn(structuredClone(db.get(k)));db.set(k,structuredClone(next))});writes=job.catch(()=>{});return job;}};
const cache=new Map();function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file);const m={exports:{}};cache.set(file,m.exports);const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext(js,{module:m,exports:m.exports,crypto,Blob,Date,FileReader:globalThis.FileReader,atob,require:n=>n==='idb-keyval'?idb:n.startsWith('.')?load(path.resolve(path.dirname(file),n)+'.ts'):n.startsWith('@/')?load(n.slice(2)+'.ts'):req(n)});return m.exports}
const lib=load('lib/client/library.ts'),store=load('lib/client/store.ts');let count=0;const check=(fn)=>{fn();count++};
const blocks=[{id:'p1',text:'Children come in the morning.',box:[0,.1,1,.2]}];
const first=await lib.addPage(null,'Reader','mr-IN','hi-IN',new Blob(['photo'],{type:'image/jpeg'}),blocks);
check(()=>assert.equal(first.page.checked,false));
await Promise.all([lib.addPage(first.book.id,'ignored','mr-IN','hi-IN',new Blob(['2'],{type:'image/jpeg'}),blocks),lib.addPage(first.book.id,'ignored','mr-IN','hi-IN',new Blob(['3'],{type:'image/jpeg'}),blocks)]);
check(()=>assert.equal(db.get(lib.LIBRARY_KEY)[0].pages.length,3));
check(()=>assert.deepEqual(Array.from(db.get(lib.LIBRARY_KEY)[0].pages,p=>p.number),[1,2,3]));
await assert.rejects(lib.addPage('missing','lost','mr-IN','hi-IN',new Blob([],{type:'image/jpeg'}),blocks));count++;
for(const drafts of [[''],['x'.repeat(2001)],[],Array(2).fill('extra')]){check(()=>assert.throws(()=>lib.correctedBlocks(blocks,drafts)))}
check(()=>assert.throws(()=>lib.correctedBlocks(Array(9).fill(blocks[0]),Array(9).fill('a'.repeat(1900)))));
const corrected=lib.applyCorrection(first.page,['Children come after school.']);
check(()=>assert.equal(corrected.revision,2));check(()=>assert.equal(corrected.checked,true));check(()=>assert.equal(corrected.original[0].text,blocks[0].text));check(()=>assert.deepEqual(Array.from(corrected.blocks[0].box),[0,.1,1,.2]));
check(()=>assert.equal(lib.applyCorrection(corrected,[' Children come after school. ']).revision,2));
await store.addCards([{q:'When?',a:'Morning',book:'Reader',from:'mr-IN',to:'hi-IN',bookId:first.book.id,pageId:first.page.id,sourceRevision:1},{q:'Legacy?',a:'Still here',book:'Old book',from:'mr-IN',to:'hi-IN'}]);
check(()=>assert.equal((db.get('manan:cards')).length,2));
await lib.updatePage(first.book.id,first.page.id,()=>corrected);
check(()=>assert.equal((db.get(lib.LIBRARY_KEY)[0].pages[0]).blocks[0].text,'Children come after school.'));
const visible=await store.loadCards();check(()=>assert.equal(visible.length,1));check(()=>assert.equal(visible[0].q,'Legacy?'));
const current={q:'When?',a:'After school',book:'Reader',from:'mr-IN',to:'hi-IN',bookId:first.book.id,pageId:first.page.id,sourceRevision:2};await Promise.all([store.addCards([current]),store.addCards([current])]);
check(()=>assert.equal((db.get('manan:cards')).filter(c=>c.sourceRevision===2).length,1));
await lib.updatePage(first.book.id,first.page.id,p=>({...p,step:'explain',paragraph:0}));check(()=>assert.equal(db.get(lib.LIBRARY_KEY)[0].pages[0].step,'explain'));
check(()=>assert.notEqual(lib.reflectionKey(first.book.id,first.page,'hi-IN'),lib.reflectionKey(first.book.id,corrected,'hi-IN')));
const word={word:'Library',meaning:'Place for books',book:'Reader',from:'mr-IN',to:'hi-IN',bookId:first.book.id,pageId:first.page.id,sourceRevision:2};
await Promise.all([store.addWord(word),store.addWord(word)]);check(()=>assert.equal(db.get('manan:cards').filter(c=>c.kind==='word'&&c.q==='Library').length,1));
const beforeWords=db.get('manan:cards').length;await store.addWord({...word,to:'en-IN'});check(()=>assert.equal(db.get('manan:cards').length,beforeWords+1));
const target=(await store.loadCards()).find(c=>c.sourceRevision===2&&c.kind!=='word');await Promise.all([store.review(target.id,3),store.addCards([{...current,q:'Another question?'}])]);
check(()=>assert(db.get('manan:cards').some(c=>c.q==='Another question?')));check(()=>assert.equal(db.get('manan:cards').find(c=>c.id===target.id).lastReview.level,3));
const renamed=await lib.renameBook(first.book.id,'My renamed reader');
check(()=>assert.equal(renamed.title,'My renamed reader'));
const unrelated=await lib.addPage(null,'Unrelated','en-IN','en-IN',new Blob(['other'],{type:'image/jpeg'}),blocks);
await lib.deletePage(first.book.id,first.page.id);
check(()=>assert.equal(db.get(lib.LIBRARY_KEY).length,2));
check(()=>assert.equal(db.get(lib.LIBRARY_KEY).find(b=>b.id===first.book.id).pages.length,2));
check(()=>assert.equal(db.get(lib.LIBRARY_KEY).some(b=>b.id===unrelated.book.id),true));
await lib.deleteBook(unrelated.book.id);
check(()=>assert.equal(db.get(lib.LIBRARY_KEY).some(b=>b.id===unrelated.book.id),false));
globalThis.FileReader=class {readAsDataURL(blob){blob.arrayBuffer().then(buf=>{this.result=`data:${blob.type||'application/octet-stream'};base64,${Buffer.from(buf).toString('base64')}`;this.onload?.()})}};
const backup=load('lib/client/backup.ts');
check(()=>assert.throws(()=>backup.validateBackup({schema:'wrong',version:1,items:[]}),/not a Manan/));
check(()=>assert.throws(()=>backup.validateBackup({schema:'manan-local-backup',version:2,items:[]}),/not supported/));
check(()=>assert.throws(()=>backup.validateBackup({schema:'manan-local-backup',version:1,created:1,items:[{key:'manan:cards',type:'json',value:null}]}),/library|cards/u));
const exported=JSON.parse(await backup.backupJson());
check(()=>assert.equal(exported.schema,'manan-local-backup'));
check(()=>assert.equal(exported.version,1));
const prepared=backup.prepareBackup(exported);
check(()=>assert(prepared.items.has(lib.LIBRARY_KEY)));
const pageScopedGuide=`manan:page-reflection:v1:${first.book.id}:${first.page.id}:1:hi-IN:guide`;
db.set(pageScopedGuide,null);
const exportedWithNullGuide=JSON.parse(await backup.backupJson());
check(()=>assert(!exportedWithNullGuide.items.some(item=>item.key===pageScopedGuide)));
const legacyText='समज: “Children"\\nA second line: बालक';
const legacyKey=`manan:reflection:v1:mr-IN:hi-IN:${JSON.stringify(['आमच्या गावात: एक वाचनालय.','शाळेनंतर बालक येतात: “पुस्तक”\\nयोग्य अर्थ'])}`;
db.set(legacyKey,legacyText);
const legacyExport=JSON.parse(await backup.backupJson());
check(()=>assert(legacyExport.items.some(item=>item.key===legacyKey&&item.value===legacyText)));
backup.prepareBackup(legacyExport);
const currentLibrary=db.get(lib.LIBRARY_KEY);
const remaining=Array.isArray(currentLibrary)&&currentLibrary.length?currentLibrary[0]:null;
if(remaining&&remaining.pages.length){
  const existingGuideKey=`manan:page-reflection:v1:${remaining.id}:${remaining.pages[0].id}:${remaining.pages[0].revision}:hi-IN:guide`;
  db.set(existingGuideKey,null);
  const existingNullExport=JSON.parse(await backup.backupJson());
  check(()=>assert(!existingNullExport.items.some(item=>item.key===existingGuideKey)));
  const compatibleGuideBackup={schema:'manan-local-backup',version:1,created:1,items:[...existingNullExport.items,{key:existingGuideKey,type:'json',value:null}]};
  backup.prepareBackup(compatibleGuideBackup);
  const malformedGuideBackup={schema:'manan-local-backup',version:1,created:1,items:[...existingNullExport.items,{key:existingGuideKey,type:'json',value:{guide:{bad:true}}}]};
  check(()=>assert.throws(()=>backup.prepareBackup(malformedGuideBackup),/guide|evidence/u));
}
const correctedLibrary=db.get(lib.LIBRARY_KEY);
if(Array.isArray(correctedLibrary)&&correctedLibrary.length){
  const owner=correctedLibrary.find(b=>b.pages?.some(p=>p.revision>=1));
  if(owner){
    const page=owner.pages[0];
    if(page.revision>=2){
    const historicalRevision=page.revision-1;
    const historicalReflection=`manan:page-reflection:v1:${owner.id}:${page.id}:${historicalRevision}:hi-IN`;
    const historicalClip=`${historicalReflection}:clip`;
    db.set(historicalReflection,'My historical reflection.');
    db.set(historicalClip,new Blob(['historical-recording'],{type:'audio/webm'}));
    db.set(`manan:page-reflection:v1:${owner.id}:${page.id}:${historicalRevision}:hi-IN:guide`,{
      note:'Historical note',
      guide:{
        ideas:[{idea:'Historical idea',paragraph:1,quote:'Older quote'}],
        recall:{q:'Old question?',a:'Old answer.',paragraph:1,quote:'Older quote'}
      }
    });
    db.set('manan:cards',[...(db.get('manan:cards')||[]),{
      id:'historical-card',
      q:'Old recall?',
      a:'Old answer.',
      book:owner.title,
      from:owner.from,
      to:owner.to,
      step:1,
      due:Date.now()+86400000,
      made:Date.now(),
      bookId:owner.id,
      pageId:page.id,
      sourceRevision:historicalRevision
    }]);
    const correctedExport=JSON.parse(await backup.backupJson());
    check(()=>assert(correctedExport.items.some(item=>item.key===historicalReflection)));
    check(()=>assert(correctedExport.items.some(item=>item.key===historicalClip)));
    check(()=>assert(correctedExport.items.some(item=>item.key.endsWith(':guide'))));
    const correctedPrepared=backup.prepareBackup(correctedExport);
    check(()=>assert(correctedPrepared.items.has(historicalReflection)));
    check(()=>assert(correctedPrepared.items.has(historicalClip)));
  }
}
}
console.log(`PASS: ${count} library/source-revision checks; no network or provider calls.`);
