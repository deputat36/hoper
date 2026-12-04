<?php
declare(strict_types=1);
const COMPARE_ANGLES=['same'=>'Сопоставимый ракурс','approximate'=>'Приблизительно тот же ракурс','different'=>'Другой ракурс того же объекта','uncertain'=>'Ракурс не установлен'];
function comparison_migrate(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS comparison_drafts(id TEXT PRIMARY KEY,place_id TEXT NOT NULL,base_sha TEXT NOT NULL,body TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,editor_id INTEGER NOT NULL REFERENCES editors(id)); CREATE TABLE IF NOT EXISTS comparison_audit(id INTEGER PRIMARY KEY,draft_id TEXT NOT NULL REFERENCES comparison_drafts(id),editor_id INTEGER NOT NULL REFERENCES editors(id),created_at TEXT NOT NULL,version INTEGER NOT NULL,action TEXT NOT NULL);");
}
function comparison_get(PDO $db,string $id):array{
 if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new InvalidArgumentException('Некорректный черновик.');
 $q=$db->prepare('SELECT * FROM comparison_drafts WHERE id=?');$q->execute([$id]);$r=$q->fetch();
 if(!$r)throw new InvalidArgumentException('Черновик отсутствует.');
 $r['body']=json_decode($r['body'],true,512,JSON_THROW_ON_ERROR);return $r;
}
function comparison_public(?array $catalog,string $pid):array{
 $p=$catalog['places'][$pid]??null;if(!$p)return [];
 $rows=[];foreach(array_merge($p['cover']?[$p['cover']]:[],$p['gallery']??[]) as $photo)if(is_array($photo)&&isset($photo['asset']))$rows[$photo['asset']]=$photo;
 return $rows;
}
function comparison_ref(PDO $db,?array $catalog,string $pid,string $ref):array{
 if(str_starts_with($ref,'public:')){
  $asset=substr($ref,7);$p=comparison_public($catalog,$pid)[$asset]??null;
  if(!$p)throw new InvalidArgumentException('Опубликованный снимок не связан с местом.');
  return ['ref'=>$ref,'asset'=>$asset,'title'=>$p['title']??'','author'=>$p['author']??'','taken'=>(string)($p['year']??''),'rights'=>$p['license']??'','source'=>$p['source']??null,'snapshot'=>hash('sha256',json_encode($p,JSON_THROW_ON_ERROR)),'ready'=>true,'published'=>true];
 }
 if(!str_starts_with($ref,'private:'))throw new InvalidArgumentException('Выберите снимок.');
 $id=substr($ref,8);$p=media_photo($db,$id);$m=media_get($db,$id);$d=media_derivative($db,$id);$links=photo_links($db,$id);
 if($p['state']==='rejected')throw new InvalidArgumentException('Материал отклонён.');
 if($p['place_id']!==$pid&&!in_array($pid,$links['places'],true))throw new InvalidArgumentException('Сначала свяжите фотографию с этим местом.');
 $published=comparison_public($catalog,$pid)['editor-'.$id]??null;
 $check=$p;$check['place_id']=$pid;
 return ['ref'=>$ref,'asset'=>'editor-'.$id,'title'=>$m['title']?:$p['filename'],'author'=>$m['author'],'taken'=>$m['taken'],'rights'=>MEDIA_RIGHTS[$m['rights']]??'','source'=>$m['source_url']?:null,'snapshot'=>hash('sha256',json_encode([$p['sha256'],$p['state'],$p['intake_rights'],$m['version'],$d['generation']??null,$links,$published],JSON_THROW_ON_ERROR)),'ready'=>(bool)$published||(!media_ready($check,$m,$d)&&in_array($pid,$links['places'],true)&&$links['catalog_sha']===($catalog['sha']??'')),'published'=>(bool)$published,'sha256'=>$p['sha256'],'preview'=>(bool)$d];
}
function comparison_new(PDO $db,int $editor,?array $catalog,array $input):string{
 $pid=field($input,'place_id',160);if(!isset($catalog['places'][$pid]))throw new InvalidArgumentException('Выберите место из каталога.');
 $id=ident();$body=['title'=>'','changes'=>'','angle'=>'uncertain','then'=>'','now'=>'','thenFrom'=>'','thenTo'=>'','nowFrom'=>'','nowTo'=>'','dateEvidence'=>'','note'=>'','confirmed'=>false,'snapshots'=>[]];
 $now=now_utc();$db->beginTransaction();
 try{
  $db->prepare('INSERT INTO comparison_drafts(id,place_id,base_sha,body,created_at,updated_at,editor_id) VALUES(?,?,?,?,?,?,?)')->execute([$id,$pid,$catalog['sha'],json_encode($body,JSON_THROW_ON_ERROR),$now,$now,$editor]);
  $db->prepare('INSERT INTO comparison_audit(draft_id,editor_id,created_at,version,action) VALUES(?,?,?,?,?)')->execute([$id,$editor,$now,1,'created']);$db->commit();return $id;
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function comparison_save(PDO $db,int $editor,string $id,int $version,?array $catalog,array $input):void{
 $db->beginTransaction();
 try{
  $r=comparison_get($db,$id);if((int)$r['version']!==$version)throw new InvalidArgumentException('Черновик изменился.');
  if(!isset($catalog['places'][$r['place_id']]))throw new InvalidArgumentException('Место отсутствует в текущем каталоге.');
  $b=[];foreach(['title'=>1000,'changes'=>12000,'angle'=>30,'then'=>120,'now'=>120,'thenFrom'=>4,'thenTo'=>4,'nowFrom'=>4,'nowTo'=>4,'dateEvidence'=>16000,'note'=>40000] as $k=>$max)$b[$k]=field($input,$k,$max);
  if(!isset(COMPARE_ANGLES[$b['angle']]))throw new InvalidArgumentException('Выберите сопоставимость ракурсов.');
  $b['snapshots']=[];foreach(['then','now'] as $key)if($b[$key]!=='')$b['snapshots'][$key]=comparison_ref($db,$catalog,$r['place_id'],$b[$key])['snapshot'];
  $b['confirmed']=($input['confirmed']??'')==='1';
  $now=now_utc();$q=$db->prepare('UPDATE comparison_drafts SET body=?,base_sha=?,version=version+1,updated_at=?,editor_id=? WHERE id=? AND version=?');
  $q->execute([json_encode($b,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),$catalog['sha'],$now,$editor,$id,$version]);
  if($q->rowCount()!==1)throw new InvalidArgumentException('Конфликт изменения.');
  $db->prepare('INSERT INTO comparison_audit(draft_id,editor_id,created_at,version,action) VALUES(?,?,?,?,?)')->execute([$id,$editor,$now,$version+1,'saved']);$db->commit();
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function comparison_years(array $b,string $key):array{
 $from=$b[$key.'From'];$to=$b[$key.'To'];
 if(!ctype_digit($from)||($to!==''&&!ctype_digit($to)))throw new InvalidArgumentException('Укажите подтверждённый год или границы периода.');
 $a=(int)$from;$z=$to===''?$a:(int)$to;
 if($a<1||$z<$a||$z>(int)gmdate('Y'))throw new InvalidArgumentException('Некорректный период съёмки.');
 return [$a,$z];
}
function comparison_patch(PDO $db,array $r,?array $catalog):array{
 $b=$r['body'];$pid=$r['place_id'];
 if(!$catalog||$r['base_sha']!==$catalog['sha'])throw new InvalidArgumentException('Каталог изменился. Сохраните после повторной сверки.');
 if(!$b['confirmed']||trim($b['dateEvidence'])===''||trim($b['title'])===''||trim($b['changes'])===''||$b['angle']==='uncertain')throw new InvalidArgumentException('Подтвердите объект, датировку, ракурс и описание изменений.');
 $old=comparison_ref($db,$catalog,$pid,$b['then']);$new=comparison_ref($db,$catalog,$pid,$b['now']);
 if($old['asset']===$new['asset']||isset($old['sha256'],$new['sha256'])&&$old['sha256']===$new['sha256'])throw new InvalidArgumentException('Нужны два разных снимка.');
 foreach(['then'=>$old,'now'=>$new] as $key=>$p){
  if(($b['snapshots'][$key]??'')!==$p['snapshot'])throw new InvalidArgumentException('Карточка снимка изменилась. Повторите сверку.');
  if(!$p['ready']||!$p['published'])throw new InvalidArgumentException('Сначала подготовьте и опубликуйте оба снимка через медиатеку, затем обновите каталог.');
 }
 [$a,$z]=comparison_years($b,'then');[$c,$d]=comparison_years($b,'now');
 if($z>=$c)throw new InvalidArgumentException('Периоды не должны пересекаться.');
 // Check known exact year metadata. Less precise strings are verified by the editor.
 foreach([[$old,$a,$z],[$new,$c,$d]] as [$p,$lo,$hi])if(preg_match('/^\d{4}$/D',$p['taken'])&&((int)$p['taken']<$lo||(int)$p['taken']>$hi))throw new InvalidArgumentException('Датировка противоречит карточке фотографии.');
 return ['schema'=>'prikhoperye-comparison-review-v1','base'=>$catalog['sha'],'id'=>'comparison-'.$r['id'],'placeId'=>$pid,'title'=>$b['title'],'changes'=>$b['changes'],'angle'=>$b['angle'],'then'=>['asset'=>$old['asset'],'fromYear'=>$a,'toYear'=>$z],'now'=>['asset'=>$new['asset'],'fromYear'=>$c,'toYear'=>$d]];
}
