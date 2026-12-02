<?php
declare(strict_types=1);
// CLI only; never expose PHP configuration to an unauthenticated request.
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require __DIR__.'/lib.php';
umask(0077);
$checks=[];
function result(string $name,bool $pass,string $detail='',bool $required=true):void{
 global $checks;$checks[]=['name'=>$name,'pass'=>$pass,'required'=>$required,'detail'=>$detail];
}
function size_bytes(string $v):int{
 if(!preg_match('/^(\d+)\s*([KMG]?)$/i',trim($v),$m))return 0;
 return (int)$m[1]*match(strtoupper($m[2])){'K'=>1024,'M'=>1048576,'G'=>1073741824,default=>1};
}
result('PHP >= 8.3',PHP_VERSION_ID>=80300,PHP_VERSION);
foreach(['pdo_sqlite','fileinfo','session','gd','exif','curl','zip'] as $ext)result('Extension '.$ext,extension_loaded($ext));
result('WebP support',function_exists('imagewebp')&&function_exists('imagecreatefromwebp'));
result('upload_max_filesize >= 15M',size_bytes(ini_get('upload_max_filesize'))>=MAX_FILE,ini_get('upload_max_filesize'));
result('post_max_size >= 70M',ini_get('post_max_size')==='0'||size_bytes(ini_get('post_max_size'))>=70*1048576,ini_get('post_max_size'));
result('max_file_uploads >= 11',(int)ini_get('max_file_uploads')>=11,ini_get('max_file_uploads'));
result('memory_limit >= 384M',ini_get('memory_limit')==='-1'||size_bytes(ini_get('memory_limit'))>=384*1048576,ini_get('memory_limit'),false);
result('file_uploads',filter_var(ini_get('file_uploads'),FILTER_VALIDATE_BOOLEAN));
try{
 $dir=private_dir();$mode=fileperms($dir);
 result('Private data directory',true);
 result('Private directory mode 0700 or stricter',($mode&0077)===0);
 $free=disk_free_space($dir);result('Free disk >= 1 GiB',$free!==false&&$free>=1073741824,$free===false?'unknown':round($free/1073741824,2).' GiB');
 $file=tempnam($dir,'preflight-');
 if($file===false)throw new RuntimeException('Cannot write');
 try{result('Private write',file_put_contents($file,'test')===4&&chmod($file,0600));}finally{unlink($file);}
 $p=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);$p->exec('CREATE TABLE test(id INTEGER)');result('SQLite transaction',true);
 if(is_file($dir.'/editor.sqlite')){
  $db=db($dir);result('Existing SQLite integrity',$db->query('PRAGMA quick_check')->fetchColumn()==='ok');
  result('Existing SQLite foreign keys',$db->query('PRAGMA foreign_key_check')->fetch()===false);
 }
}catch(Throwable $e){result('Private storage or SQLite',false,'Check permissions and placement');}
if(in_array('--network',$argv,true)){
 try{require __DIR__.'/catalog.php';$r=json_decode(catalog_http('https://api.github.com/repos/deputat36/hoper/commits/main',2*1048576),true,512,JSON_THROW_ON_ERROR);
  $sha=$r['sha']??'';if(!is_string($sha)||!preg_match('/^[a-f0-9]{40}$/D',$sha))throw new RuntimeException('SHA');
  $cat=catalog_parse(catalog_http('https://raw.githubusercontent.com/deputat36/hoper/'.$sha.'/data/catalog.js',12*1048576),$sha);
  result('Read-only GitHub access',true,count($cat['places']).' places');
 }catch(Throwable $e){result('Read-only GitHub access',false,'Network check failed',false);}
}
$failed=array_filter($checks,fn($c)=>$c['required']&&!$c['pass']);
echo json_encode(['ready_for_cli_setup'=>!$failed,'checks'=>$checks,'warning'=>'CLI settings may differ from PHP-FPM. HTTPS and webroot require live acceptance tests.'],JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR).PHP_EOL;
exit($failed?1:0);
