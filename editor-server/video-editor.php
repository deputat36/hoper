<?php
declare(strict_types=1);
const VIDEO_TYPES=['contributors'=>'Автор / проект','videos'=>'Видеоролик','playlists'=>'Плейлист'];
function video_migrate(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS video_drafts(id TEXT PRIMARY KEY,kind TEXT NOT NULL,entity_id TEXT NOT NULL,base_sha TEXT NOT NULL,previous TEXT,body TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,editor_id INTEGER NOT NULL REFERENCES editors(id)); CREATE TABLE IF NOT EXISTS video_draft_audit(id INTEGER PRIMARY KEY,draft_id TEXT NOT NULL REFERENCES video_drafts(id),editor_id INTEGER NOT NULL REFERENCES editors(id),created_at TEXT NOT NULL,version INTEGER NOT NULL,action TEXT NOT NULL);");
}
function video_snapshot(?array $c):array{
 if(!$c||!isset($c['video']['contributors'],$c['video']['videos'],$c['video']['playlists']))throw new InvalidArgumentException('Обновите видеокаталог.');return $c;
}
function video_existing(array $c,string $kind,string $id):?array{
 if($kind==='contributors')return $c['video']['contributors'][$id]??null;
 foreach($c['video'][$kind]??[] as $r)if($r['id']===$id)return $r;return null;
}
function video_get(PDO $db,string $id):array{
 if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new InvalidArgumentException('Некорректный черновик.');
 $q=$db->prepare('SELECT * FROM video_drafts WHERE id=?');$q->execute([$id]);$r=$q->fetch();
 if(!$r)throw new InvalidArgumentException('Черновик не найден.');
 foreach(['previous','body'] as $k)$r[$k]=$r[$k]===null?null:json_decode($r[$k],true,512,JSON_THROW_ON_ERROR);return $r;
}
function video_new(PDO $db,int $editor,?array $catalog,array $input):string{
 $c=video_snapshot($catalog);$kind=field($input,'kind',20);$entity=field($input,'entity_id',80);
 if(!isset(VIDEO_TYPES[$kind]))throw new InvalidArgumentException('Выберите тип.');
 $old=$entity===''?null:video_existing($c,$kind,$entity);
 if($entity!==''&&!$old)throw new InvalidArgumentException('Запись отсутствует.');
 $id=ident();if(!$old)$entity=($kind==='contributors'?'author':($kind==='videos'?'video':'playlist')).'-editor-'.substr($id,0,20);
 $record=$old??($kind==='contributors'?[]:['id'=>$entity]);
 $body=['record'=>$record,'note'=>'','evidence'=>'','checked'=>'','confirmed'=>false];
 $now=now_utc();$db->beginTransaction();
 try{
  $db->prepare('INSERT INTO video_drafts(id,kind,entity_id,base_sha,previous,body,created_at,updated_at,editor_id) VALUES(?,?,?,?,?,?,?,?,?)')->execute([$id,$kind,$entity,$c['sha'],$old===null?null:json_encode($old,JSON_THROW_ON_ERROR),json_encode($body,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),$now,$now,$editor]);
  $db->prepare('INSERT INTO video_draft_audit(draft_id,editor_id,created_at,version,action) VALUES(?,?,?,?,?)')->execute([$id,$editor,$now,1,'created']);$db->commit();return $id;
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function video_vk_url(string $s):?array{
 if(!filter_var($s,FILTER_VALIDATE_URL)||preg_match('/[\s<>\\\\]/',$s))return null;
 $u=parse_url($s);
 if(($u['scheme']??'')!=='https'||!in_array(strtolower($u['host']??''),['vk.com','www.vk.com','m.vk.com','vkvideo.ru','www.vkvideo.ru','vk.ru','www.vk.ru'],true)||isset($u['user'])||isset($u['pass'])||isset($u['port']))return null;
 return $u;
}
function video_identity(string $s,bool $playlist=false):?string{
 $u=video_vk_url($s);if(!$u)return null;
 $re=$playlist?'~^/video/playlist/(-?[1-9][0-9]*)_([1-9][0-9]*)/?$~D':'~^/video(-?[1-9][0-9]*)_([1-9][0-9]*)/?$~D';
 if(preg_match($re,$u['path']??'',$m))return $m[1].'_'.$m[2];
 // Read-only legacy embed URLs for duplicate detection, never construct new embeds.
 if(!$playlist&&($u['path']??'')==='/video_ext.php'){
  parse_str($u['query']??'',$q);
  if(is_string($q['oid']??null)&&is_string($q['id']??null)&&preg_match('/^-?[1-9][0-9]*$/D',$q['oid'])&&preg_match('/^[1-9][0-9]*$/D',$q['id']))return $q['oid'].'_'.$q['id'];
 }
 return null;
}
function video_ids(array $input,string $key):array{
 $a=$input[$key]??[];if(!is_array($a)||count($a)>30)throw new InvalidArgumentException('Не более 30 связей каждого типа.');
 foreach($a as $v)if(!is_string($v)||!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',$v))throw new InvalidArgumentException('Некорректная связь.');
 return array_values(array_unique($a));
}
function video_save(PDO $db,int $editor,string $id,int $version,array $input):void{
 $db->beginTransaction();
 try{
  $r=video_get($db,$id);if((int)$r['version']!==$version)throw new InvalidArgumentException('Черновик изменился.');
  $v=$r['body']['record'];$kind=$r['kind'];
  if($kind==='contributors'){
   $v=['name'=>field($input,'name',500),'publicProfile'=>($input['publicProfile']??'')==='1'];
   foreach(['projectName','projectDescription','profileUrl'] as $k){$s=field($input,$k,4000);if($s!=='')$v[$k]=$s;}
  }elseif($kind==='playlists'){
   $v=['id'=>$r['entity_id'],'title'=>field($input,'title',500),'contributorId'=>field($input,'contributorId',80),'url'=>field($input,'url',3000),'receivedAt'=>field($input,'receivedAt',10),'accessStatus'=>field($input,'accessStatus',30)];
  }else{
   $v=['id'=>$r['entity_id'],'title'=>field($input,'title',640),'description'=>field($input,'description',3200),'source'=>field($input,'source',3000),'contributorId'=>field($input,'contributorId',80),'placeIds'=>video_ids($input,'placeIds'),'routeIds'=>video_ids($input,'routeIds'),'playlistIds'=>video_ids($input,'playlistIds'),'published'=>($input['published']??'')==='1','externalOnly'=>true];
   $order=field($input,'order',10);$duration=field($input,'durationSeconds',10);
   if(!ctype_digit($order)||(int)$order>10000000||($duration!==''&&(!ctype_digit($duration)||(int)$duration<1||(int)$duration>10000000)))throw new InvalidArgumentException('Проверьте порядок и длительность.');
   $v['order']=(int)$order;if($duration!=='')$v['durationSeconds']=(int)$duration;
  }
  $body=['record'=>$v,'note'=>field($input,'note',40000),'evidence'=>field($input,'evidence',12000),'checked'=>field($input,'checked',10),'confirmed'=>($input['confirmed']??'')==='1'];
  $now=now_utc();$q=$db->prepare('UPDATE video_drafts SET body=?,version=version+1,updated_at=?,editor_id=? WHERE id=? AND version=?');$q->execute([json_encode($body,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),$now,$editor,$id,$version]);
  if($q->rowCount()!==1)throw new InvalidArgumentException('Конфликт изменения.');
  $db->prepare('INSERT INTO video_draft_audit(draft_id,editor_id,created_at,version,action) VALUES(?,?,?,?,?)')->execute([$id,$editor,$now,$version+1,'saved']);$db->commit();
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function video_patch(array $r,?array $catalog):array{
 $c=video_snapshot($catalog);$b=$r['body'];$v=$b['record'];$kind=$r['kind'];
 if($r['base_sha']!==$c['sha']||video_existing($c,$kind,$r['entity_id'])!==$r['previous'])throw new InvalidArgumentException('Каталог изменился. Нужна сверка и новый черновик.');
 if(!$b['confirmed']||trim($b['evidence'])===''||!plan_date($b['checked'])||$b['checked']>gmdate('Y-m-d'))throw new InvalidArgumentException('Сохраните подтверждение прав, доступности и дату проверки.');
 if($kind==='contributors'){
  $profile=isset($v['profileUrl'])?video_vk_url($v['profileUrl']):null;
  if(empty($v['name'])||isset($v['profileUrl'])&&(!$profile||isset($profile['query'])||isset($profile['fragment']))||!empty($v['publicProfile'])&&(empty($v['projectName'])||empty($v['projectDescription'])))throw new InvalidArgumentException('Проверьте имя, профиль и описание проекта.');
  if(!empty($r['previous']['publicProfile'])&&empty($v['publicProfile']))throw new InvalidArgumentException('Снятие опубликованного профиля требует отдельного выпуска удаления страниц.');
  foreach($c['video']['contributors'] as $key=>$a)if($key!==$r['entity_id']&&place_norm($a['name'])===place_norm($v['name']))throw new InvalidArgumentException('Возможный дубль автора.');
 }else{
  if(empty($v['title'])||!isset($c['video']['contributors'][$v['contributorId']??'']))throw new InvalidArgumentException('Заполните название и выберите существующего автора.');
  if($kind==='playlists'){
   $u=video_vk_url($v['url']??'');$identity=video_identity($v['url']??'',true);
   if(!$identity||!$u||isset($u['query'])||isset($u['fragment'])||!plan_date($v['receivedAt']??'')||$v['receivedAt']>gmdate('Y-m-d')||!in_array($v['accessStatus']??'',['pending-review','reviewed','unavailable'],true))throw new InvalidArgumentException('Проверьте ссылку, дату и статус плейлиста.');
   foreach($c['video']['playlists'] as $p)if($p['id']!==$v['id']&&video_identity($p['url'],true)===$identity)throw new InvalidArgumentException('Плейлист уже существует.');
  }else{
   $u=video_vk_url($v['source']??'');$identity=video_identity($v['source']??'');
   if(!$u||!$identity||!preg_match('~^/video-?[1-9][0-9]*_[1-9][0-9]*/?$~D',$u['path']??'')||isset($u['query'])||isset($u['fragment']))throw new InvalidArgumentException('Используйте прямую публичную ссылку на обычное видео VK, без ключей и параметров.');
   if($r['previous']&&video_identity($r['previous']['source'])!==$identity)throw new InvalidArgumentException('Смена оригинала требует новой записи.');
   if(!preg_match('/^.{1,160}$/usD',$v['title'])||!preg_match('/^.{0,800}$/usD',$v['description']??''))throw new InvalidArgumentException('Название до 160, описание до 800 символов.');
   foreach($c['video']['videos'] as $old)if($old['id']!==$v['id']&&video_identity($old['source'])===$identity)throw new InvalidArgumentException('Видео уже существует.');
   if($v['published']&&!$v['placeIds']&&!$v['routeIds'])throw new InvalidArgumentException('Для публикации нужна привязка к месту или маршруту.');
   foreach($v['placeIds'] as $pid)if(!isset($c['places'][$pid]))throw new InvalidArgumentException('Место отсутствует.');
   foreach($v['routeIds'] as $rid)if(!in_array($rid,array_column($c['routes'],'id'),true))throw new InvalidArgumentException('Маршрут отсутствует.');
   foreach($v['playlistIds'] as $pid)if(!video_existing($c,'playlists',$pid))throw new InvalidArgumentException('Плейлист отсутствует.');
  }
 }
 if($v===$r['previous'])throw new InvalidArgumentException('Нет изменений.');
 return ['schema'=>'prikhoperye-video-patch-v1','base'=>$c['sha'],'kind'=>$kind,'id'=>$r['entity_id'],'previous'=>$r['previous'],'record'=>$v];
}
