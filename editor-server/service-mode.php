<?php
declare(strict_types=1);
// Persistent private lock file: never unlink or replace it while processes are running.
function service_lock(string $dir,int $mode){
 $path=$dir.'/service.lock';
 if(is_link($path))throw new RuntimeException('Unsafe service lock');
 $fp=fopen($path,'c+b');
 if(!$fp)throw new RuntimeException('Cannot open service lock');
 if(!chmod($path,0600)||!flock($fp,$mode)){fclose($fp);return null;}
 return $fp;
}
function service_paused(string $dir):bool{
 clearstatcache(true,$dir.'/maintenance.flag');
 return file_exists($dir.'/maintenance.flag')||is_link($dir.'/maintenance.flag');
}
function service_guard(string $dir){
 $fp=service_lock($dir,LOCK_SH|LOCK_NB);
 if(!$fp)return null;
 if(service_paused($dir)){fclose($fp);return null;}
 return $fp;
}
function service_mode(string $dir,string $action):string{
 if(!in_array($action,['on','off','status'],true))throw new InvalidArgumentException('Use on, off or status.');
 if($action==='status')return service_paused($dir)?'paused':'open';
 $fp=service_lock($dir,LOCK_EX|LOCK_NB);
 if(!$fp)throw new RuntimeException('Active request or worker. Retry after it completes; maintenance state was not changed.');
 try{
  $path=$dir.'/maintenance.flag';
  if(is_link($path))throw new RuntimeException('Unsafe maintenance marker');
  if($action==='on'&&!service_paused($dir)){
   $marker=fopen($path,'xb');
   if(!$marker)throw new RuntimeException('Cannot create maintenance marker');
   fclose($marker);
   if(!chmod($path,0600))throw new RuntimeException('Cannot secure maintenance marker');
  }
  if($action==='off'&&service_paused($dir)&&!unlink($path))throw new RuntimeException('Cannot remove maintenance marker');
  return service_paused($dir)?'paused':'open';
 }finally{fclose($fp);}
}
