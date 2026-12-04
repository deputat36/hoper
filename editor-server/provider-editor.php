<?php
declare(strict_types=1);
// Drafts use the current public provider contract; no duplicate place or fact records.
const PROVIDER_KINDS=['excursion'=>'Экскурсия','rental'=>'Прокат','activity'=>'Самостоятельная активность','lodging'=>'Размещение','workshop'=>'Мастер-класс','performance'=>'Спектакль'];
function provider_migrate(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS provider_drafts(id TEXT PRIMARY KEY,kind TEXT NOT NULL,entity_id TEXT NOT NULL,base_sha TEXT NOT NULL,previous TEXT,body TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,editor_id INTEGER NOT NULL REFERENCES editors(id)); CREATE TABLE IF NOT EXISTS provider_draft_audit(id INTEGER PRIMARY KEY,draft_id TEXT NOT NULL REFERENCES provider_drafts(id),editor_id INTEGER NOT NULL REFERENCES editors(id),created_at TEXT NOT NULL,version INTEGER NOT NULL,action TEXT NOT NULL);");
}
function provider_snapshot(?array $catalog):array{
 $c=place_snapshot($catalog);
 if(($c['providers']['schemaVersion']??null)!==1)throw new InvalidArgumentException('Обновите каталог организаций и услуг.');
 return $c;
}
function provider_existing(array $c,string $kind,string $id):?array{
 foreach($c['providers'][$kind]??[] as $r)if($r['id']===$id)return $r;return null;
}
function provider_get(PDO $db,string $id):array{
 if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new InvalidArgumentException('Некорректный черновик.');
 $q=$db->prepare('SELECT * FROM provider_drafts WHERE id=?');$q->execute([$id]);$r=$q->fetch();
 if(!$r)throw new InvalidArgumentException('Черновик не найден.');
 $r['body']=json_decode($r['body'],true,512,JSON_THROW_ON_ERROR);
 $r['previous']=$r['previous']===null?null:json_decode($r['previous'],true,512,JSON_THROW_ON_ERROR);return $r;
}
function provider_new(PDO $db,int $editor,?array $catalog,array $input):string{
 $c=provider_snapshot($catalog);$kind=field($input,'kind',30);$entity=field($input,'entity_id',160);
 if(!in_array($kind,['organizations','services'],true))throw new InvalidArgumentException('Выберите тип.');
 $previous=$entity===''?null:provider_existing($c,$kind,$entity);
 if($entity!==''&&!$previous)throw new InvalidArgumentException('Сущность отсутствует в каталоге.');
 $id=ident();if(!$previous)$entity=($kind==='organizations'?'org-':'svc-').'editor-'.substr($id,0,20);
 $body=['record'=>$previous??['id'=>$entity],'note'=>'','confirmed'=>false];
 $now=now_utc();$db->beginTransaction();
 try{
  $db->prepare('INSERT INTO provider_drafts(id,kind,entity_id,base_sha,previous,body,created_at,updated_at,editor_id) VALUES(?,?,?,?,?,?,?,?,?)')->execute([$id,$kind,$entity,$c['sha'],$previous===null?null:json_encode($previous,JSON_THROW_ON_ERROR),json_encode($body,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),$now,$now,$editor]);
  $db->prepare('INSERT INTO provider_draft_audit(draft_id,editor_id,created_at,version,action) VALUES(?,?,?,?,?)')->execute([$id,$editor,$now,1,'created']);$db->commit();return $id;
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function provider_save(PDO $db,int $editor,string $id,int $version,array $input):void{
 $db->beginTransaction();
 try{
  $r=provider_get($db,$id);if((int)$r['version']!==$version)throw new InvalidArgumentException('Черновик изменился. Обновите страницу.');
  $record=['id'=>$r['entity_id'],'placeId'=>field($input,'placeId',160)];
  if($r['kind']==='organizations')$record['source']=field($input,'source',160);
  else{
   foreach(['providerId','kind','name'] as $k)$record[$k]=field($input,$k,1000);
   $keys=$input['factKeys']??[];
   if(!is_array($keys)||count($keys)>count(PLACE_FIELDS))throw new InvalidArgumentException('Некорректный список фактов.');
   foreach($keys as $k)if(!is_string($k)||!isset(PLACE_FIELDS[$k]))throw new InvalidArgumentException('Неизвестный факт.');
   $record['factKeys']=array_values(array_unique($keys));
   $question=field($input,'question',3000);if($question!=='')$record['question']=$question;
  }
  $samePlace=($r['body']['record']['placeId']??'')===$record['placeId'];
  if(!$samePlace){
   if($r['kind']==='organizations')$record['source']='';
   else{$record['factKeys']=[];unset($record['question']);}
  }
  $body=['record'=>$record,'note'=>field($input,'note',40000),'confirmed'=>$samePlace&&($input['confirmed']??'')==='1'];
  $now=now_utc();$q=$db->prepare('UPDATE provider_drafts SET body=?,version=version+1,updated_at=?,editor_id=? WHERE id=? AND version=?');$q->execute([json_encode($body,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR),$now,$editor,$id,$version]);
  if($q->rowCount()!==1)throw new InvalidArgumentException('Конфликт изменения.');
  $db->prepare('INSERT INTO provider_draft_audit(draft_id,editor_id,created_at,version,action) VALUES(?,?,?,?,?)')->execute([$id,$editor,$now,$version+1,'saved']);$db->commit();
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function provider_patch(array $r,?array $catalog):array{
 $c=provider_snapshot($catalog);if($r['base_sha']!==$c['sha'])throw new InvalidArgumentException('Каталог обновился. Создайте новый черновик после сверки.');
 if(!$r['body']['confirmed'])throw new InvalidArgumentException('Подтвердите проверку организации или услуги.');
 $e=$r['body']['record'];$pid=$e['placeId']??'';
 if(!isset($c['places'][$pid]))throw new InvalidArgumentException('Выберите существующее место.');
 if(provider_existing($c,$r['kind'],$r['entity_id'])!==$r['previous'])throw new InvalidArgumentException('Опубликованная запись изменилась.');
 $facts=$c['visits']['places'][$pid]['facts']??[];$sources=$c['visits']['sources'];
 if($r['kind']==='organizations'){
  $s=$e['source']??'';
  if(!isset($sources[$s])||!in_array($s,array_column($facts,'source'),true))throw new InvalidArgumentException('Источник должен подтверждать факт в карточке организации.');
  foreach($c['providers']['organizations'] as $o)if($o['placeId']===$pid&&$o['id']!==$e['id'])throw new InvalidArgumentException('Для этого места уже существует организация.');
  if($r['previous']&&$r['previous']['placeId']!==$pid)throw new InvalidArgumentException('Перенос организации требует отдельной проверки связей.');
 }else{
  if(!provider_existing($c,'organizations',$e['providerId']??'')||!isset(PROVIDER_KINDS[$e['kind']??''])||trim($e['name']??'')===''||empty($e['factKeys']))throw new InvalidArgumentException('Выберите организацию, тип, название и подтверждённые факты.');
  foreach($e['factKeys'] as $k)if(empty($facts[$k]['text'])||!isset($sources[$facts[$k]['source']??'']))throw new InvalidArgumentException('В карточке нет подтверждения: '.(PLACE_FIELDS[$k]??$k));
  if(isset($e['question'])){
   $matches=array_filter($c['visits']['places'][$pid]['questions']??[],fn($q)=>$q['question']===$e['question']&&!empty($q['answer'])&&isset($sources[$q['source']??'']));
   if(count($matches)!==1)throw new InvalidArgumentException('Вопрос должен существовать в опубликованной карточке.');
  }
  foreach($c['providers']['services'] as $s)if($s['id']!==$e['id']&&$s['providerId']===$e['providerId']&&$s['placeId']===$pid&&place_norm($s['name'])===place_norm($e['name']))throw new InvalidArgumentException('Возможный дубль услуги.');
 }
 if($r['previous']===$e)throw new InvalidArgumentException('Нет изменений для выпуска.');
 return ['schema'=>'prikhoperye-provider-patch-v1','base'=>$c['sha'],'kind'=>$r['kind'],'previous'=>$r['previous'],'record'=>$e];
}
