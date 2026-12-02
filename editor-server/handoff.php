<?php
declare(strict_types=1);
// A handoff package, NOT the existing apply-release.py format. Contains only explicitly approved public fields and derived images.
function media_handoff(PDO $db,string $dir,string $id,?array $catalog,string $expectedSha,int $metadataVersion,int $linkVersion,string $generation):string{
 if(!$catalog||$catalog['sha']!==$expectedSha)throw new InvalidArgumentException('Обновите каталог и повторите проверку.');
 if(!extension_loaded('zip'))throw new InvalidArgumentException('Для пакета требуется расширение PHP Zip.');
 storage_guard($dir,20*1048576);
 $temp=tempnam($dir,'handoff-');if($temp===false)throw new RuntimeException('Cannot create package');
 $zip=new ZipArchive();$opened=false;
 try{
  $db->beginTransaction();
  $p=media_photo($db,$id);$m=media_get($db,$id);$d=media_derivative($db,$id);$links=photo_links($db,$id);
  if((int)$m['version']!==$metadataVersion||$links['version']!==$linkVersion||!$d||$d['generation']!==$generation)throw new InvalidArgumentException('Снимок изменился. Обновите страницу.');
  if(!$links['places']||$links['catalog_sha']!==$expectedSha)throw new InvalidArgumentException('Подтвердите связи с текущей версией каталога.');
  $p['place_id']=$links['places'][0];$missing=media_ready($p,$m,$d);
  if($missing)throw new InvalidArgumentException('Не готово: '.implode('; ',$missing));
  $targets=[];
  foreach($links['places'] as $place){
   $row=$catalog['places'][$place]??null;if(!$row)throw new InvalidArgumentException('Место отсутствует в каталоге.');
   $cover=in_array($place,$links['covers'],true);
   $targets[]=['place_id'=>$place,'preferred_cover'=>$cover,'expected_cover'=>$row['cover']];
  }
  $asset='editor-'.$id;$files=[];
  foreach([false,true] as $thumb){
   $path=media_file($db,$dir,$id,$thumb);
   if(!$path)throw new InvalidArgumentException('Нет файла WebP. Подготовьте снимок повторно.');
   $name='media/photos/'.$asset.($thumb?'-thumb':'').'.webp';
   $files[]=['path'=>$name,'sha256'=>hash_file('sha256',$path),'local'=>$path];
  }
  $manifest=['schema'=>'prikhoperye-photo-handoff-v1','base'=>$expectedSha,'asset'=>$asset,'title'=>$m['title'],'caption'=>$m['title'],'alt'=>$m['alt'],'author'=>$m['author'],'year'=>$m['taken'],'rights'=>['mode'=>$m['rights']==='permission'?'author_permission':'licensed_copy','code'=>$m['rights'],'source'=>$m['source_url']?:null],'width'=>(int)$d['width'],'height'=>(int)$d['height'],'thumbWidth'=>(int)$d['thumb_width'],'thumbHeight'=>(int)$d['thumb_height'],'targets'=>$targets,'files'=>array_map(fn($f)=>['path'=>$f['path'],'sha256'=>$f['sha256']],$files)];
  if($zip->open($temp,ZipArchive::OVERWRITE)!==true)throw new RuntimeException('Cannot open package');$opened=true;
  if(!$zip->addFromString('photo-release.json',json_encode($manifest,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT)))throw new RuntimeException('Cannot write manifest');
  foreach($files as $f)if(!$zip->addFile($f['local'],$f['path']))throw new RuntimeException('Cannot add derivative');
  if(!$zip->close())throw new RuntimeException('Cannot close package');$opened=false;
  $db->commit();return $temp;
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();if($opened)$zip->close();@unlink($temp);throw $e;}
}
