<?php
declare(strict_types=1);
// Count actual logical file sizes; the hosting account's real quota must be checked separately.
const STORAGE_RESERVE=128*1048576;
const STORAGE_WARNING=512*1048576;
function storage_limit():?int{
 $value=getenv('PRIKHOPERYE_STORAGE_LIMIT_MB');
 if($value===false||$value==='')return null;
 if(!preg_match('/^[1-9][0-9]{0,6}$/D',$value))throw new RuntimeException('Invalid storage limit configuration');
 return (int)$value*1048576;
}
function storage_stats(string $dir):array{
 $rows=[];
 foreach(['photos'=>'Оригиналы','derivatives'=>'Оптимизированные фото и миниатюры','release-queue'=>'Архивы выпусков','sessions'=>'Сессии'] as $name=>$label){
  $bytes=0;$count=0;$path=$dir.'/'.$name;
  if(is_link($path))throw new RuntimeException('Unsafe storage directory');
  if(is_dir($path))foreach(new DirectoryIterator($path) as $f){
   if($f->isDot())continue;
   if($f->isLink()||!$f->isFile())throw new RuntimeException('Unexpected storage entry');
   $bytes+=$f->getSize();$count++;
  }
  $rows[$name]=['label'=>$label,'bytes'=>$bytes,'count'=>$count];
 }
 $rows['database']=['label'=>'База данных и каталог','bytes'=>0,'count'=>0];
 foreach(['editor.sqlite','editor.sqlite-journal','editor.sqlite-wal','editor.sqlite-shm','catalog.json'] as $name){
  $path=$dir.'/'.$name;if(is_link($path))throw new RuntimeException('Unsafe storage file');
  if(is_file($path)){$size=filesize($path);if($size===false)throw new RuntimeException('Cannot measure file');$rows['database']['bytes']+=$size;$rows['database']['count']++;}
 }
 $rows['temporary']=['label'=>'Временные архивы','bytes'=>0,'count'=>0];
 foreach(new DirectoryIterator($dir) as $f)if(str_starts_with($f->getFilename(),'handoff-')){
  if($f->isLink()||!$f->isFile())throw new RuntimeException('Unsafe temporary archive');
  $rows['temporary']['bytes']+=$f->getSize();$rows['temporary']['count']++;
 }
 $total=array_sum(array_column($rows,'bytes'));$free=@disk_free_space($dir);$limit=storage_limit();
 return ['rows'=>$rows,'total'=>$total,'free'=>$free===false?null:(int)$free,'limit'=>$limit,'remaining'=>$limit===null?null:max(0,$limit-$total)];
}
function storage_budget(?int $free,?int $remaining,int $bytes):bool{
 return $bytes>=0&&($free===null||$free>=STORAGE_RESERVE+$bytes)&&($remaining===null||$remaining>=$bytes);
}
function storage_guard(string $dir,int $bytes):void{
 // Preserve text-only intake; existing receipts are checked before this guard.
 if($bytes<=0)return;
 $free=@disk_free_space($dir);$limit=storage_limit();
 $remaining=$limit===null?null:storage_stats($dir)['remaining'];
 if(!storage_budget($free===false?null:(int)$free,$remaining,$bytes))throw new InvalidArgumentException('Недостаточно места для новых файлов. Сохраните исходники у себя и обратитесь к руководителю редакции. Уже сохранённые материалы не удалены.');
}
function storage_format(?int $n):string{
 if($n===null)return 'Не определено';
 return $n>=1073741824?number_format($n/1073741824,2,',',' ').' ГиБ':number_format($n/1048576,2,',',' ').' МиБ';
}
