<?php
declare(strict_types=1);
// CLI only. Import an optional public-only bootstrap archive, without extracting files.
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require __DIR__.'/lib.php';require __DIR__.'/catalog.php';
umask(0077);
const BOOTSTRAP_FILES=['catalog.js','place-visits.json','providers.json','events.json','historical-people.json','historical-timeline.json','articles.json','entity-registry.js','videos.js'];
function bootstrap_read(string $path):array{
 $z=new ZipArchive();if($z->open($path,ZipArchive::RDONLY)!==true)throw new RuntimeException('Invalid bootstrap archive');
 try{
  $expected=['manifest.json',...BOOTSTRAP_FILES];$actual=[];
  for($i=0;$i<$z->numFiles;$i++)$actual[]=$z->getNameIndex($i);
  sort($expected);sort($actual);if($expected!==$actual)throw new RuntimeException('Unexpected bootstrap files');
  $stat=$z->statName('manifest.json');if(!$stat||$stat['size']>16384)throw new RuntimeException('Invalid manifest');
  $m=json_decode($z->getFromName('manifest.json'),true,32,JSON_THROW_ON_ERROR);
  if(($m['schema']??'')!=='prikhoperye-catalog-bootstrap-v1'||!preg_match('/^[a-f0-9]{40}$/D',$m['sha']??'')||!is_array($m['files']??null)||count($m['files'])!==count(BOOTSTRAP_FILES))throw new RuntimeException('Invalid manifest');
  return catalog_snapshot($m['sha'],function(string $file,int $max)use($z,$m){
   if(!in_array($file,BOOTSTRAP_FILES,true))throw new RuntimeException('Unexpected file');
   $s=$z->statName($file);if(!$s||$s['size']>$max)throw new RuntimeException('Bootstrap file too large');
   $raw=$z->getFromName($file);if(!is_string($raw)||strlen($raw)!==$s['size']||!is_string($m['files'][$file]??null)||!hash_equals($m['files'][$file],hash('sha256',$raw)))throw new RuntimeException('Bootstrap checksum mismatch');
   return $raw;
  });
 }finally{$z->close();}
}
try{
 $dir=private_dir();
 if(($argv[1]??'')==='--online'&&count($argv)===2)$s=catalog_refresh($dir);
 elseif(($argv[1]??'')==='--offline'&&(count($argv)===3||count($argv)===4&&$argv[3]==='--replace')){
  $s=bootstrap_read($argv[2]);$old=catalog_read($dir);
  if($old&&$old['sha']!==$s['sha']&&($argv[3]??'')!=='--replace')throw new RuntimeException('Existing different revision: review before explicitly using --replace');
  catalog_install_snapshot($dir,$s);
 }else throw new InvalidArgumentException('Usage: php catalog-sync.php --online OR --offline ARCHIVE [--replace]');
 echo json_encode(['sha'=>$s['sha'],'places'=>count($s['places']),'routes'=>count($s['routes']),'source'=>($argv[1]==='--online'?'GitHub main':'offline public archive')],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE).PHP_EOL;
}catch(Throwable $e){fwrite(STDERR,$e->getMessage().PHP_EOL);exit(1);}
