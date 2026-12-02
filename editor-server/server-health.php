<?php
declare(strict_types=1);
// Shared diagnostics for CLI and authenticated web UI; no phpinfo, paths or secrets.
function server_size(string $v):int{
 if(!preg_match('/^(\d+)\s*([KMG]?)$/i',trim($v),$m))return 0;
 return (int)$m[1]*match(strtoupper($m[2])){'K'=>1024,'M'=>1048576,'G'=>1073741824,default=>1};
}
function server_checks(string $dir,?array $catalog=null,bool $web=false):array{
 $rows=[];$add=function(string $name,bool $ok,string $detail='',bool $required=true)use(&$rows){$rows[]=['name'=>$name,'pass'=>$ok,'detail'=>$detail,'required'=>$required];};
 $add('PHP 8.3+',PHP_VERSION_ID>=80300,PHP_VERSION);
 foreach(['pdo_sqlite','fileinfo','session','gd','exif','curl','zip'] as $ext)$add('PHP: '.$ext,extension_loaded($ext));
 $add('WebP',function_exists('imagewebp')&&function_exists('imagecreatefromwebp'));
 $add('Размер одного файла ≥ 15 МБ',server_size(ini_get('upload_max_filesize'))>=MAX_FILE,ini_get('upload_max_filesize'));
 $add('Размер запроса ≥ 70 МБ',ini_get('post_max_size')==='0'||server_size(ini_get('post_max_size'))>=70*1048576,ini_get('post_max_size'));
 $add('max_file_uploads ≥ 11',(int)ini_get('max_file_uploads')>=11,ini_get('max_file_uploads'));
 $add('Загрузка файлов',filter_var(ini_get('file_uploads'),FILTER_VALIDATE_BOOLEAN));
 $add('Рекомендуемая память ≥ 384 МБ',ini_get('memory_limit')==='-1'||server_size(ini_get('memory_limit'))>=384*1048576,ini_get('memory_limit'),false);
 $add('Закрытая папка данных',is_dir($dir)&&is_writable($dir)&&((fileperms($dir)&0077)===0));
 foreach(['photos','sessions','derivatives','release-queue'] as $name){
  $p=$dir.'/'.$name;$add('Хранилище: '.$name,is_dir($p)&&!is_link($p)&&is_writable($p)&&((fileperms($p)&0077)===0));
 }
 $p=$dir.'/editor.sqlite';$add('Файл базы',is_file($p)&&!is_link($p)&&is_readable($p)&&is_writable($p)&&((fileperms($p)&0077)===0));
 $free=disk_free_space($dir);$add('Свободное место файловой системы ≥ 1 ГБ',$free!==false&&$free>=1073741824,$free===false?'Не определено':round($free/1073741824,2).' ГБ',false);
 $add('Каталог загружен',isset($catalog['sha'],$catalog['places'],$catalog['profiles'],$catalog['video']),$catalog?count($catalog['places']).' мест':'Нет кэша',false);
 if($web){
  $add('HTTPS',in_array(strtolower((string)($_SERVER['HTTPS']??'')),['on','1'],true));
  $params=session_get_cookie_params();$add('Защищённые cookies',$params['secure']&&$params['httponly']&&strtolower($params['samesite']??'')==='strict');
 }
 return $rows;
}
