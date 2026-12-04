<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/links.php';require __DIR__.'/handoff.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$dir=sys_get_temp_dir().'/editor-catalog-'.ident();mkdir($dir,0700);mkdir($dir.'/photos',0700);
try{
 $sha=str_repeat('a',40);$raw='export default {"places":[{"id":"museum","name":"Музей","locality":"Борисоглебск","cover":{"asset":"previous"}},{"id":"park","name":"Парк","locality":"Чигорак"}]};';
 $catalog=catalog_parse($raw,$sha);check(count($catalog['places'])===2,'Parse catalog');
 check(catalog_input($catalog,['place_id'=>'museum','place_name'=>'WRONG'])['place_name']==='Музей','Canonical name');
 rejects(fn()=>catalog_input($catalog,['place_id'=>'missing']),'Unknown ID accepted');
 check(catalog_input(null,['place_id'=>'museum'],'museum')['place_id']==='museum','Offline retention');
 $db=db($dir);migrate($db);media_migrate($db);links_migrate($db);links_migrate($db);
 $db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester',password_hash('test-password-1234',PASSWORD_DEFAULT)]);
 $inbox=add_inbox($db,$dir,1,['place_id'=>'museum','place_name'=>'Музей','note'=>'PRIVATE-INBOX','rights'=>'confirmed'],[]);
 $id=ident();$path=$dir.'/photos/'.$id;$im=imagecreatetruecolor(100,50);imagejpeg($im,$path);imagedestroy($im);
 $p=photo_meta($path);$db->prepare('INSERT INTO photos(id,inbox_id,filename,mime,bytes,sha256,width,height) VALUES(?,?,?,?,?,?,?,?)')->execute([$id,$inbox,'PRIVATE-FILENAME.jpg',$p['mime'],$p['bytes'],$p['sha256'],$p['width'],$p['height']]);
 $m=['title'=>'Панорама','alt'=>'Парк и музей','author'=>'Автор','taken'=>'2026','rights'=>'permission','source_url'=>'','evidence'=>'PRIVATE-PROOF'];
 media_save($db,$id,1,0,$m);$d=media_prepare($db,$dir,$id,1);
 $input=['catalog_sha'=>$sha,'places'=>['museum','park'],'covers'=>['museum']];
 rejects(fn()=>links_save($db,$id,1,0,$catalog,array_replace($input,['covers'=>['unknown']])),'Unrelated cover');
 rejects(fn()=>links_save($db,$id,1,0,$catalog,array_replace($input,['catalog_sha'=>str_repeat('b',40)])),'Stale catalog');
 links_save($db,$id,1,0,$catalog,$input);check(photo_links($db,$id)['places']===['museum','park'],'Multiple place links');
 rejects(fn()=>links_save($db,$id,1,0,$catalog,$input),'Stale links accepted');
 rejects(fn()=>media_handoff($db,$dir,$id,$catalog,$sha,1,1,$d['generation']),'Unapproved release');
 change_state($db,1,$inbox,1,'accepted','Checked');
 $file=media_handoff($db,$dir,$id,$catalog,$sha,1,1,$d['generation']);$zip=new ZipArchive();check($zip->open($file)===true,'ZIP open');
 check($zip->numFiles===3,'Only manifest and 2 derivatives');$json=$zip->getFromName('photo-release.json');$manifest=json_decode($json,true,512,JSON_THROW_ON_ERROR);
 check(!str_contains($json,'PRIVATE-'),'Private fields leaked');
 check($manifest['rights']['mode']==='author_permission'&&$manifest['rights']['source']===null,'Author permission preserved');
 check($manifest['targets'][0]['expected_cover']['asset']==='previous','Old cover retained for conflict check');
 foreach($manifest['files'] as $f)check(hash('sha256',$zip->getFromName($f['path']))===$f['sha256'],'File checksum');
 $zip->close();unlink($file);
 links_save($db,$id,1,1,$catalog,['catalog_sha'=>$sha,'places'=>['park'],'covers'=>[]]);check(media_photo($db,$id)['state']==='needs-source','Link change invalidates approval');
 rejects(fn()=>media_handoff($db,$dir,$id,$catalog,$sha,1,1,$d['generation']),'Old package revision accepted');
 echo "editor-catalog: OK\n";
}finally{unset($db);foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir,FilesystemIterator::SKIP_DOTS),RecursiveIteratorIterator::CHILD_FIRST) as $p){if($p->isDir())rmdir($p->getPathname());else unlink($p->getPathname());}rmdir($dir);}
