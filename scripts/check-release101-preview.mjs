// Temporary read-only CI preview for release 101. Remove before merge.
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const run=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',maxBuffer:24*1024*1024});
const tmp=await mkdtemp(join(tmpdir(),'hoper-101-'));
try{
 const patch=JSON.parse(await readFile('docs/release-101-tambov-museums.json','utf8'));
 patch.base=run('git',['rev-parse','HEAD']).trim();
 const file=join(tmp,'patch.json');await writeFile(file,JSON.stringify(patch));
 console.log(run('python',['scripts/apply-release.py',file,'--write']));
 const files=run('git',['diff','--name-only']).trim().split('\n').filter(Boolean);
 console.log('RELEASE101_FILES '+JSON.stringify(files));
 // Emit reproducible text changes without printing unchanged public catalogue data.
 for(const path of files){
  const before=run('git',['show','HEAD:'+path]),after=await readFile(path,'utf8');
  let start=0;while(start<before.length&&start<after.length&&before[start]===after[start])start++;
  let tail=0;while(tail<before.length-start&&tail<after.length-start&&before[before.length-1-tail]===after[after.length-1-tail])tail++;
  const replacement=after.slice(start,after.length-tail);
  const rec={path,start,end:before.length-tail,text:replacement};
  // Separate large records into individually parseable lines.
  const chunks=[];for(let i=0;i<rec.text.length;i+=12000)chunks.push(rec.text.slice(i,i+12000));
  console.log('RELEASE101_META '+JSON.stringify({path,start,end:rec.end,chunks:chunks.length}));
  for(let i=0;i<chunks.length;i++)console.log('RELEASE101_CHUNK '+JSON.stringify({path,i,text:chunks[i]}));
 }
}finally{
 run('git',['restore','--worktree','--','.']);
 await rm(tmp,{recursive:true,force:true});
}
