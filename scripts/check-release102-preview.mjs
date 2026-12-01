// Temporary read-only CI preview for release 102. Remove before merge.
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const run=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',maxBuffer:24*1024*1024});
const tmp=await mkdtemp(join(tmpdir(),'hoper-102-'));
try{
 const patch=JSON.parse(await readFile('docs/release-102-muchkap.json','utf8'));
 patch.base=run('git',['rev-parse','HEAD']).trim();
 const file=join(tmp,'patch.json');await writeFile(file,JSON.stringify(patch));
 console.log(run('python',['scripts/apply-release.py',file,'--write']));
 const files=run('git',['diff','--name-only']).trim().split('\n').filter(Boolean);
 console.log('RELEASE102_FILES '+JSON.stringify(files));
 for(const path of files){
  const before=run('git',['show','HEAD:'+path]),after=await readFile(path,'utf8');
  let start=0;while(start<before.length&&start<after.length&&before[start]===after[start])start++;
  let tail=0;while(tail<before.length-start&&tail<after.length-start&&before[before.length-1-tail]===after[after.length-1-tail])tail++;
  const replacement=after.slice(start,after.length-tail);
  const rec={path,start,end:before.length-tail,text:replacement};
  const chunks=[];for(let i=0;i<rec.text.length;i+=12000)chunks.push(rec.text.slice(i,i+12000));
  console.log('RELEASE102_META '+JSON.stringify({path,start,end:rec.end,chunks:chunks.length}));
  for(let i=0;i<chunks.length;i++)console.log('RELEASE102_CHUNK '+JSON.stringify({path,i,text:chunks[i]}));
 }
}finally{
 run('git',['restore','--worktree','--','.']);
 await rm(tmp,{recursive:true,force:true});
}
