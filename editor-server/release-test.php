<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/links.php';require __DIR__.'/handoff.php';require __DIR__.'/release.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException|PDOException $e){return;}throw new RuntimeException($label);}
$dir=sys_get_temp_dir().'/editor-release-'.ident();mkdir($dir,0700);mkdir($dir.'/photos',0700);
try{
 $db=db($dir);migrate($db);media_migrate($db);links_migrate($db);release_migrate($db);release_migrate($db);
 $db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester',password_hash('test-password-1234',PASSWORD_DEFAULT)]);
 $sha=str_repeat('a',40);$catalog=catalog_parse('export default {"places":[{"id":"museum","name":"Музей"}]};',$sha);
 $inbox=add_inbox($db,$dir,1,['place_id'=>'museum','place_name'=>'Музей','note'=>'PRIVATE-INBOX','rights'=>'confirmed'],[]);
 $id=ident();$path=$dir.'/photos/'.$id;$im=imagecreatetruecolor(100,50);imagejpeg($im,$path);imagedestroy($im);
 $p=photo_meta($path);$db->prepare('INSERT INTO photos(id,inbox_id,filename,mime,bytes,sha256,width,height) VALUES(?,?,?,?,?,?,?,?)')->execute([$id,$inbox,'PRIVATE-FILE.jpg',$p['mime'],$p['bytes'],$p['sha256'],$p['width'],$p['height']]);
 $m=['title'=>'Панорама','alt'=>'Музей','author'=>'Автор','taken'=>'2026','rights'=>'permission','source_url'=>'','evidence'=>'PRIVATE-PROOF'];
 media_save($db,$id,1,0,$m);$d=media_prepare($db,$dir,$id,1);
 links_save($db,$id,1,0,$catalog,['catalog_sha'=>$sha,'places'=>['museum'],'covers'=>['museum']]);
 change_state($db,1,$inbox,1,'accepted','Checked');
 rejects(fn()=>release_enqueue($db,$dir,1,$id,$catalog,$sha,1,1,$d['generation'],false),'Cover replacement silently deferred');
 $job=release_enqueue($db,$dir,1,$id,$catalog,$sha,1,1,$d['generation'],true);
 $row=release_latest($db,$id);
 check($row['status']==='queued'&&$row['id']===$job,'Queue record');
 check(hash_file('sha256',$dir.'/release-queue/'.$job.'.zip')===$row['package_sha'],'Immutable package checksum');
 check(release_locked($db,$inbox),'Lock enabled');
 rejects(fn()=>release_enqueue($db,$dir,1,$id,$catalog,$sha,1,1,$d['generation'],true),'Duplicate active job');
 rejects(fn()=>change_state($db,1,$inbox,2,'rejected',''),'Inbox unlocked');
 rejects(fn()=>media_save($db,$id,1,1,$m),'Metadata unlocked');
 rejects(fn()=>links_save($db,$id,1,1,$catalog,['catalog_sha'=>$sha,'places'=>[]]),'Links unlocked');
 rejects(fn()=>release_decide($db,$job,1,'approve'),'Premature approval');
 $db->prepare("UPDATE release_jobs SET status='review' WHERE id=?")->execute([$job]);
 release_decide($db,$job,1,'approve');check(release_latest($db,$id)['status']==='approved','Approve review');
 release_decide($db,$job,1,'cancel');check(!release_locked($db,$inbox),'Cancellation unlocks intake');
 change_state($db,1,$inbox,2,'needs-source','Review again');
 check((int)$db->query('SELECT COUNT(*) FROM release_audit')->fetchColumn()===3,'Audit trail');
 echo "editor-release: OK\n";
}finally{unset($db);foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir,FilesystemIterator::SKIP_DOTS),RecursiveIteratorIterator::CHILD_FIRST) as $p){if($p->isDir())rmdir($p->getPathname());else unlink($p->getPathname());}rmdir($dir);}
