<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$dir=sys_get_temp_dir().'/editor-media-'.ident();mkdir($dir,0700);mkdir($dir.'/photos',0700);putenv('PRIKHOPERYE_EDITOR_DATA='.$dir);
try{
 $db=db($dir);migrate($db);media_migrate($db);media_migrate($db);
 $db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester',password_hash('test-secret-1234',PASSWORD_DEFAULT)]);
 $inbox=add_inbox($db,$dir,1,['place_id'=>'bsk-museum','place_name'=>'Музей','note'=>'Материалы','rights'=>'confirmed'],[]);
 $id=ident();$path=$dir.'/photos/'.$id;
 $im=imagecreatetruecolor(2000,1000);imagefill($im,0,0,imagecolorallocate($im,210,120,40));imagejpeg($im,$path,90);imagedestroy($im);
 $p=photo_meta($path);$q=$db->prepare('INSERT INTO photos(id,inbox_id,filename,mime,bytes,sha256,width,height) VALUES(?,?,?,?,?,?,?,?)');
 $q->execute([$id,$inbox,'photo.jpg',$p['mime'],$p['bytes'],$p['sha256'],$p['width'],$p['height']]);
 $q->execute([ident(),$inbox,'duplicate.jpg',$p['mime'],$p['bytes'],$p['sha256'],$p['width'],$p['height']]);
 check(media_duplicates($db,media_photo($db,$id))===1,'Exact duplicate');
 $metadata=['title'=>'Музей','alt'=>'Фасад музея','author'=>'Автор','taken'=>'2026','rights'=>'permission','source_url'=>'','evidence'=>'Разрешение подтверждено редактором'];
 rejects(fn()=>media_save($db,$id,1,0,array_replace($metadata,['evidence'=>''])),'Permission without evidence');
 rejects(fn()=>media_save($db,$id,1,0,array_replace($metadata,['rights'=>'cc-by-4','source_url'=>''])),'License without source');
 media_save($db,$id,1,0,$metadata);
 rejects(fn()=>media_save($db,$id,1,0,$metadata),'Stale metadata accepted');
 check(media_get($db,$id)['version']===1,'Metadata saved');
 $d=media_prepare($db,$dir,$id,1);check($d['width']===1600&&$d['height']===800&&$d['thumb_width']===520&&$d['thumb_height']===260,'WebP dimensions');
 check(hash_file('sha256',$path)===$p['sha256'],'Original changed');
 $thumb=media_file($db,$dir,$id,true);check(is_string($thumb)&&getimagesize($thumb)['mime']==='image/webp','Safe derivative');
 check(count(media_ready(media_photo($db,$id),media_get($db,$id),media_derivative($db,$id)))===1,'Missing acceptance');
 change_state($db,1,$inbox,1,'accepted','Checked');
 check(media_ready(media_photo($db,$id),media_get($db,$id),media_derivative($db,$id))===[],'Ready for release review');
 edit_inbox($db,1,$inbox,2,['place_id'=>'bsk-museum','place_name'=>'Музей','note'=>'Уточнено','rights'=>'unknown']);
 check(media_photo($db,$id)['state']==='needs-source','Editing invalidates approval');
 rejects(fn()=>edit_inbox($db,1,$inbox,2,['note'=>'старое','rights'=>'unknown']),'Stale inbox accepted');
 check(count(media_ready(media_photo($db,$id),media_get($db,$id),media_derivative($db,$id)))===2,'Recheck rights');
 change_state($db,1,$inbox,3,'accepted','Checked again');
 media_save($db,$id,1,1,array_replace($metadata,['alt'=>'Уточнённая подпись']));
 check(media_photo($db,$id)['state']==='needs-source','Photo metadata edit invalidates approval');
 check((int)$db->query('SELECT COUNT(*) FROM photo_audit')->fetchColumn()===3,'Photo history');
 echo "editor-media: OK\n";
}finally{unset($db);foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir,FilesystemIterator::SKIP_DOTS),RecursiveIteratorIterator::CHILD_FIRST) as $p){if($p->isDir())rmdir($p->getPathname());else unlink($p->getPathname());}rmdir($dir);}
