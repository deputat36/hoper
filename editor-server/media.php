<?php
declare(strict_types=1);
// No original image is ever served inline. Only freshly encoded derivatives.
const MEDIA_MAX_PIXELS=24_000_000;
const MEDIA_RIGHTS=['unknown'=>'Не установлены','permission'=>'Разрешение автора для портала','cc-by-4'=>'CC BY 4.0','cc-by-sa-4'=>'CC BY-SA 4.0','cc-by-sa-3'=>'CC BY-SA 3.0','cc-by-3'=>'CC BY 3.0','cc0'=>'CC0 1.0','public-domain'=>'Общественное достояние'];
function media_migrate(PDO $db):void {
 $db->exec("CREATE TABLE IF NOT EXISTS photo_editorial(photo_id TEXT PRIMARY KEY REFERENCES photos(id), title TEXT NOT NULL DEFAULT '', alt TEXT NOT NULL DEFAULT '', author TEXT NOT NULL DEFAULT '', taken TEXT NOT NULL DEFAULT '', rights TEXT NOT NULL DEFAULT 'unknown', source_url TEXT NOT NULL DEFAULT '', evidence TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, editor_id INTEGER NOT NULL REFERENCES editors(id));
 CREATE TABLE IF NOT EXISTS photo_derivatives(photo_id TEXT PRIMARY KEY REFERENCES photos(id), width INTEGER NOT NULL, height INTEGER NOT NULL, thumb_width INTEGER NOT NULL, thumb_height INTEGER NOT NULL, prepared_at TEXT NOT NULL, generation TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS photo_audit(id INTEGER PRIMARY KEY, photo_id TEXT NOT NULL REFERENCES photos(id), editor_id INTEGER NOT NULL REFERENCES editors(id), created_at TEXT NOT NULL, action TEXT NOT NULL, previous_json TEXT NOT NULL, next_json TEXT NOT NULL);");
}
function media_dir(string $dir):string{
 $p=$dir.'/derivatives';
 if(!is_dir($p)&&!mkdir($p,0700)&&!is_dir($p))throw new RuntimeException('Cannot create derivatives');
 if(is_link($p)||realpath($p)!==$p)throw new RuntimeException('Invalid derivatives directory');
 return $p;
}
function media_photo(PDO $db,string $id):array{
 if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new InvalidArgumentException('Некорректный снимок.');
 $q=$db->prepare('SELECT photos.*,inbox.state,inbox.place_id,inbox.rights AS intake_rights FROM photos JOIN inbox ON inbox.id=photos.inbox_id WHERE photos.id=?');$q->execute([$id]);$p=$q->fetch();
 if(!$p)throw new InvalidArgumentException('Снимок не найден.');return $p;
}
function media_get(PDO $db,string $id):array{
 $q=$db->prepare('SELECT * FROM photo_editorial WHERE photo_id=?');$q->execute([$id]);return $q->fetch()?:['photo_id'=>$id,'title'=>'','alt'=>'','author'=>'','taken'=>'','rights'=>'unknown','source_url'=>'','evidence'=>'','version'=>0];
}
function media_https(string $s):bool{
 if(!filter_var($s,FILTER_VALIDATE_URL))return false;
 $p=parse_url($s);return ($p['scheme']??'')==='https'&&!empty($p['host'])&&!isset($p['user'])&&!isset($p['pass']);
}
function media_save(PDO $db,string $id,int $editor,int $version,array $input):void{
 $p=media_photo($db,$id);
 if($p['state']==='published')throw new InvalidArgumentException('Снимок уже опубликован; нужен отдельный выпуск правок.');
 $new=[];foreach(['title'=>1000,'alt'=>2000,'author'=>1000,'taken'=>100,'rights'=>40,'source_url'=>3000,'evidence'=>16000] as $k=>$max)$new[$k]=field($input,$k,$max);
 if(!isset(MEDIA_RIGHTS[$new['rights']])||($new['source_url']!==''&&!media_https($new['source_url'])))throw new InvalidArgumentException('Проверьте права и ссылку HTTPS.');
 if($new['rights']==='permission'&&($new['author']===''||$new['evidence']===''))throw new InvalidArgumentException('Для разрешения автора нужны имя и закрытое подтверждение.');
 if(!in_array($new['rights'],['permission','unknown'],true)&&$new['source_url']==='')throw new InvalidArgumentException('Для открытой лицензии укажите публичный первоисточник.');
 $db->beginTransaction();
 try{
  $p=media_photo($db,$id);if($p['state']==='published')throw new InvalidArgumentException('Снимок опубликован.');
  $old=media_get($db,$id);if((int)$old['version']!==$version)throw new InvalidArgumentException('Карточка фото изменилась. Обновите страницу.');
  $now=now_utc();$q=$db->prepare('INSERT INTO photo_editorial(photo_id,title,alt,author,taken,rights,source_url,evidence,version,updated_at,editor_id) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(photo_id) DO UPDATE SET title=excluded.title,alt=excluded.alt,author=excluded.author,taken=excluded.taken,rights=excluded.rights,source_url=excluded.source_url,evidence=excluded.evidence,version=excluded.version,updated_at=excluded.updated_at,editor_id=excluded.editor_id WHERE photo_editorial.version=?');
  $q->execute([$id,...array_values($new),$version+1,$now,$editor,$version]);
  if($q->rowCount()!==1)throw new InvalidArgumentException('Конфликт изменения.');
  $db->prepare('INSERT INTO photo_audit(photo_id,editor_id,created_at,action,previous_json,next_json) VALUES(?,?,?,?,?,?)')->execute([$id,$editor,$now,'metadata',json_encode($old,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),json_encode($new,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE)]);
  if($p['state']==='accepted'){
   $db->prepare("UPDATE inbox SET state='needs-source',updated_at=?,version=version+1 WHERE id=? AND state='accepted'")->execute([$now,$p['inbox_id']]);
   $db->prepare('INSERT INTO audit(inbox_id,editor_id,created_at,previous_state,new_state,note) VALUES(?,?,?,?,?,?)')->execute([$p['inbox_id'],$editor,$now,'accepted','needs-source','Изменены сведения о фотографии; требуется повторная проверка']);
  }
  $db->commit();
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function media_orient(GdImage $im,int $o):GdImage{
 if(in_array($o,[2,5,7],true))imageflip($im,IMG_FLIP_HORIZONTAL);
 if($o===4)imageflip($im,IMG_FLIP_VERTICAL);
 $angle=match($o){3=>180,5=>90,6=>-90,7=>-90,8=>90,default=>0};
 if($angle!==0){$rot=imagerotate($im,$angle,0);if(!$rot)throw new RuntimeException('Rotation failed');imagedestroy($im);return $rot;}return $im;
}
function media_resize(GdImage $im,int $max,string $path,int $quality):array{
 $w=imagesx($im);$h=imagesy($im);$scale=min(1,$max/max($w,$h));$nw=max(1,(int)round($w*$scale));$nh=max(1,(int)round($h*$scale));
 $dst=imagecreatetruecolor($nw,$nh);if(!$dst)throw new RuntimeException('Allocation failed');
 try{
  // Flatten transparency against white; photos remain visually faithful.
  imagefill($dst,0,0,imagecolorallocate($dst,255,255,255));
  if(!imagecopyresampled($dst,$im,0,0,0,0,$nw,$nh,$w,$h)||!imagewebp($dst,$path,$quality)||!is_file($path)||filesize($path)<12)throw new RuntimeException('WebP conversion failed');
  if(!chmod($path,0600))throw new RuntimeException('Permission failed');
  $info=getimagesize($path);if(!$info||$info['mime']!=='image/webp'||$info[0]!==$nw||$info[1]!==$nh)throw new RuntimeException('Derivative invalid');
  return [$nw,$nh];
 }finally{imagedestroy($dst);}
}
function media_memory_limit():int{
 $v=trim(ini_get('memory_limit'));if($v==='-1')return PHP_INT_MAX;
 if(!preg_match('/^(\d+)\s*([KMG]?)$/i',$v,$m))return 0;
 return (int)$m[1]*(match(strtoupper($m[2])){'K'=>1024,'M'=>1048576,'G'=>1073741824,default=>1});
}
function media_prepare(PDO $db,string $dir,string $id,int $editor):array{
 $p=media_photo($db,$id);
 if($p['state']==='published')throw new InvalidArgumentException('Снимок опубликован.');
 if(!extension_loaded('gd')||!function_exists('imagewebp')||!function_exists('exif_read_data'))throw new InvalidArgumentException('На сервере нужны GD с WebP и EXIF.');
 $path=$dir.'/photos/'.$id;$meta=photo_meta($path);
 if(!hash_equals($p['sha256'],$meta['sha256']))throw new RuntimeException('Original checksum mismatch');
 $pixels=$meta['width']*$meta['height'];
 // Conservative guard: decoder + rotation + resample + runtime headroom.
 if($pixels>MEDIA_MAX_PIXELS||$pixels*12+memory_get_usage(true)+32*1048576>media_memory_limit())throw new InvalidArgumentException('Снимок слишком большой для безопасной обработки на этом сервере. Оригинал сохранён.');
 storage_guard($dir,16*1048576);
 $target=media_dir($dir);$generation=ident();$stem=$target.'/'.$id.'-'.$generation;
 $large=$stem.'.webp';$small=$stem.'-thumb.webp';$im=null;
 try{
  $im=match($meta['mime']){'image/jpeg'=>@imagecreatefromjpeg($path),'image/png'=>@imagecreatefrompng($path),'image/webp'=>@imagecreatefromwebp($path)};
  if(!$im)throw new InvalidArgumentException('Файл не удалось полностью декодировать.');
  if($meta['mime']==='image/jpeg'){$ex=@exif_read_data($path,'IFD0');$im=media_orient($im,(int)($ex['Orientation']??1));}
  [$w,$h]=media_resize($im,1600,$large,84);[$tw,$th]=media_resize($im,520,$small,78);
  $db->beginTransaction();
  if(media_photo($db,$id)['state']==='published')throw new InvalidArgumentException('Снимок опубликован.');
  $old=media_derivative($db,$id);
  $db->prepare('INSERT INTO photo_derivatives(photo_id,width,height,thumb_width,thumb_height,prepared_at,generation) VALUES(?,?,?,?,?,?,?) ON CONFLICT(photo_id) DO UPDATE SET width=excluded.width,height=excluded.height,thumb_width=excluded.thumb_width,thumb_height=excluded.thumb_height,prepared_at=excluded.prepared_at,generation=excluded.generation')->execute([$id,$w,$h,$tw,$th,now_utc(),$generation]);
  $db->prepare('INSERT INTO photo_audit(photo_id,editor_id,created_at,action,previous_json,next_json) VALUES(?,?,?,?,?,?)')->execute([$id,$editor,now_utc(),'prepare',json_encode($old,JSON_THROW_ON_ERROR),json_encode(['generation'=>$generation,'width'=>$w,'height'=>$h],JSON_THROW_ON_ERROR)]);
  $db->commit();
  // Retain previous generation until controlled cleanup to avoid races with downloads.
  return ['width'=>$w,'height'=>$h,'thumb_width'=>$tw,'thumb_height'=>$th,'generation'=>$generation];
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();@unlink($large);@unlink($small);throw $e;}
 finally{if($im instanceof GdImage)imagedestroy($im);}
}
function media_derivative(PDO $db,string $id):?array{
 $q=$db->prepare('SELECT * FROM photo_derivatives WHERE photo_id=?');$q->execute([$id]);return $q->fetch()?:null;
}
function media_file(PDO $db,string $dir,string $id,bool $thumb):?string{
 media_photo($db,$id);$d=media_derivative($db,$id);
 if(!$d||!preg_match('/^[a-f0-9]{32}$/D',$d['generation']))return null;
 $p=media_dir($dir).'/'.$id.'-'.$d['generation'].($thumb?'-thumb':'').'.webp';
 return is_file($p)&&!is_link($p)?$p:null;
}
function media_duplicates(PDO $db,array $p):int{
 $q=$db->prepare('SELECT COUNT(*) FROM photos WHERE sha256=? AND id<>?');$q->execute([$p['sha256'],$p['id']]);return (int)$q->fetchColumn();
}
function media_ready(array $p,array $m,?array $d):array{
 $missing=[];
 if($p['state']!=='accepted')$missing[]='Материал не принят редактором';
 if($p['intake_rights']!=='confirmed')$missing[]='Общее разрешение не подтверждено';
 if($p['place_id']==='')$missing[]='Нет связи с карточкой';
 foreach(['title'=>'Название','alt'=>'Описание для доступности','author'=>'Автор','taken'=>'Дата или период съёмки'] as $k=>$label)if(trim($m[$k]??'')==='')$missing[]=$label;
 if(($m['rights']??'unknown')==='unknown')$missing[]='Права на конкретный снимок';
 if(!$d)$missing[]='Нет оптимизированных файлов';
 return $missing;
}
