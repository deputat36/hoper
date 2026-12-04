<?php
declare(strict_types=1);
require __DIR__.'/lib.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$dir=sys_get_temp_dir().'/editor-storage-'.ident();mkdir($dir,0700);
try{
 putenv('PRIKHOPERYE_STORAGE_LIMIT_MB=2');
 foreach(['photos','derivatives','release-queue','sessions'] as $name)mkdir($dir.'/'.$name,0700);
 file_put_contents($dir.'/photos/'.ident(),str_repeat('a',400000));
 file_put_contents($dir.'/derivatives/'.ident().'.webp',str_repeat('b',200000));
 file_put_contents($dir.'/release-queue/'.ident().'.zip',str_repeat('c',100000));
 file_put_contents($dir.'/catalog.json','{}');
 $s=storage_stats($dir);
 check($s['rows']['photos']['bytes']===400000&&$s['rows']['photos']['count']===1,'Original sizes');
 check($s['rows']['derivatives']['bytes']===200000&&$s['rows']['release-queue']['bytes']===100000,'Derivative and package sizes');
 check($s['total']===700002&&$s['remaining']===2*1048576-700002,'Configured budget arithmetic');
 check(!storage_budget(STORAGE_RESERVE-1,null,1),'Filesystem reserve');
 check(storage_budget(STORAGE_RESERVE+10,10,10),'Boundary accepted');
 check(!storage_budget(null,9,10),'Configured budget guard');
 check(storage_budget(null,null,1),'Unknown capacity not falsely measured');
 rejects(fn()=>storage_guard($dir,2*1048576),'Oversized binary write accepted');
 storage_guard($dir,0);
 $db=db($dir);migrate($db);
 $db->exec("INSERT INTO editors(login,password_hash) VALUES('tester','fixture')");
 $id=add_inbox($db,$dir,1,['note'=>'Текст','rights'=>'unknown'],[],'a'.str_repeat('0',31));
 rejects(fn()=>add_inbox($db,$dir,1,['note'=>'Фото','rights'=>'unknown'],[['sha256'=>str_repeat('f',64),'filename'=>'fixture.jpg','bytes'=>2*1048576]],str_repeat('b',32)),'Quota must reject before moving files');
 check((int)$db->query('SELECT count(*) FROM inbox')->fetchColumn()===1,'No partial intake');
 check((int)$db->query('SELECT count(*) FROM intake_receipts')->fetchColumn()===1,'No false receipt');
 check((int)$db->query('SELECT count(*) FROM photos')->fetchColumn()===0,'No photo row');
 check(storage_stats($dir)['rows']['photos']['bytes']===400000,'Existing original preserved');
 putenv('PRIKHOPERYE_STORAGE_LIMIT_MB');
 check(storage_stats($dir)['limit']===null,'Optional limit not invented');
 echo "editor-storage: OK\n";
}finally{
 putenv('PRIKHOPERYE_STORAGE_LIMIT_MB');
 unset($db);
 foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir,FilesystemIterator::SKIP_DOTS),RecursiveIteratorIterator::CHILD_FIRST) as $p){if($p->isDir())rmdir($p->getPathname());else unlink($p->getPathname());}rmdir($dir);
}
