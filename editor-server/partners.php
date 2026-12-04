<?php
declare(strict_types=1);
// Private relationships, never a public provider or author registry.
const PARTNER_TYPES=['culture'=>'Учреждение культуры','museum'=>'Музей / архив','tourism'=>'Туристическая организация','authority'=>'Орган власти / администрация','author'=>'Автор / фотограф / краевед','community'=>'Общественная организация','business'=>'Бизнес','other'=>'Другое'];
const PARTNER_STATES=['potential'=>'Потенциальный партнёр','contacted'=>'Связались','discussion'=>'Обсуждение','cooperation'=>'Сотрудничаем','paused'=>'На паузе','declined'=>'Отказ / не заинтересован'];
const PARTNER_CHANNELS=['meeting'=>'Встреча','call'=>'Звонок','message'=>'Сообщение','email'=>'Письмо','other'=>'Другое'];
function partner_migrate(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS editorial_partners(id TEXT PRIMARY KEY,name TEXT NOT NULL,type TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'potential',locality TEXT NOT NULL DEFAULT '',contact_name TEXT NOT NULL DEFAULT '',contact_details TEXT NOT NULL DEFAULT '',contact_basis TEXT NOT NULL DEFAULT '',public_url TEXT NOT NULL DEFAULT '',purpose TEXT NOT NULL DEFAULT '',note TEXT NOT NULL DEFAULT '',version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,editor_id INTEGER NOT NULL REFERENCES editors(id));
 CREATE TABLE IF NOT EXISTS partner_links(partner_id TEXT NOT NULL REFERENCES editorial_partners(id),kind TEXT NOT NULL,entity_id TEXT NOT NULL,PRIMARY KEY(partner_id,kind,entity_id));
 CREATE TABLE IF NOT EXISTS partner_interactions(id TEXT PRIMARY KEY,partner_id TEXT NOT NULL REFERENCES editorial_partners(id),channel TEXT NOT NULL,occurred TEXT NOT NULL,summary TEXT NOT NULL,created_at TEXT NOT NULL,editor_id INTEGER NOT NULL REFERENCES editors(id));
 CREATE TABLE IF NOT EXISTS partner_tasks(partner_id TEXT NOT NULL REFERENCES editorial_partners(id),task_id TEXT NOT NULL REFERENCES editorial_tasks(id),PRIMARY KEY(partner_id,task_id));
 CREATE TABLE IF NOT EXISTS partner_audit(id INTEGER PRIMARY KEY,partner_id TEXT NOT NULL REFERENCES editorial_partners(id),action TEXT NOT NULL,version INTEGER NOT NULL,created_at TEXT NOT NULL,editor_id INTEGER NOT NULL REFERENCES editors(id));
 CREATE INDEX IF NOT EXISTS partner_interactions_date ON partner_interactions(partner_id,occurred DESC);
 CREATE INDEX IF NOT EXISTS partner_tasks_reverse ON partner_tasks(task_id);");
}
function partner_get(PDO $db,string $id):array{
 if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new InvalidArgumentException('Некорректная карточка партнёра.');
 $q=$db->prepare('SELECT * FROM editorial_partners WHERE id=?');$q->execute([$id]);$r=$q->fetch();
 if(!$r)throw new InvalidArgumentException('Партнёр не найден.');
 return $r;
}
function partner_duplicate(PDO $db,string $name,string $locality,string $except=''):bool{
 foreach($db->query('SELECT id,name,locality FROM editorial_partners') as $p)if($p['id']!==$except&&place_norm($p['name'])===place_norm($name)&&place_norm($p['locality'])===place_norm($locality))return true;
 return false;
}
function partner_audit(PDO $db,string $id,int $editor,string $action,int $version):void{
 $db->prepare('INSERT INTO partner_audit(partner_id,action,version,created_at,editor_id) VALUES(?,?,?,?,?)')->execute([$id,$action,$version,now_utc(),$editor]);
}
function partner_new(PDO $db,int $editor,array $input):string{
 $name=field($input,'name',1000);$type=field($input,'type',30);$locality=field($input,'locality',1000);
 if($name===''||!isset(PARTNER_TYPES[$type]))throw new InvalidArgumentException('Введите имя или название и выберите тип.');
 $db->beginTransaction();try{
  if(partner_duplicate($db,$name,$locality))throw new InvalidArgumentException('Возможный дубль партнёра. Проверьте существующие карточки.');
  $id=ident();$now=now_utc();
  $db->prepare('INSERT INTO editorial_partners(id,name,type,locality,created_at,updated_at,editor_id) VALUES(?,?,?,?,?,?,?)')->execute([$id,$name,$type,$locality,$now,$now,$editor]);
  partner_audit($db,$id,$editor,'created',1);$db->commit();return $id;
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function partner_entities(?array $catalog,string $kind):array{
 if(!$catalog)return [];
 $rows=[];
 if($kind==='place')foreach($catalog['places']??[] as $p)$rows[$p['id']]=$p['name'].' · '.$p['locality'];
 elseif($kind==='organization')foreach($catalog['providers']['organizations']??[] as $p)$rows[$p['id']]=$catalog['places'][$p['placeId']]['name']??$p['id'];
 elseif($kind==='author')foreach($catalog['video']['contributors']??[] as $id=>$p)$rows[$id]=$p['name'];
 return $rows;
}
function partner_link_valid(PDO $db,?array $catalog,string $kind,string $id):bool{
 if($kind==='inbox'){
  if(!preg_match('/^[a-f0-9]{32}$/D',$id))return false;
  $q=$db->prepare('SELECT 1 FROM inbox WHERE id=?');$q->execute([$id]);return (bool)$q->fetchColumn();
 }
 return isset(partner_entities($catalog,$kind)[$id]);
}
function partner_save(PDO $db,int $editor,string $id,int $version,?array $catalog,string $action,array $input):void{
 $db->beginTransaction();try{
  $r=partner_get($db,$id);if((int)$r['version']!==$version)throw new InvalidArgumentException('Карточка изменилась. Обновите страницу.');
  if($action==='partner-save'){
   $v=[];foreach(['name'=>1000,'type'=>30,'state'=>30,'locality'=>1000,'contact_name'=>1000,'contact_details'=>4000,'contact_basis'=>4000,'public_url'=>3000,'purpose'=>12000,'note'=>40000] as $k=>$max)$v[$k]=field($input,$k,$max);
   if($v['name']===''||!isset(PARTNER_TYPES[$v['type']],PARTNER_STATES[$v['state']])||($v['public_url']!==''&&!media_https($v['public_url'])))throw new InvalidArgumentException('Проверьте название, тип, статус и публичную ссылку HTTPS.');
   if(($v['contact_name']!==''||$v['contact_details']!=='')&&$v['contact_basis']==='')throw new InvalidArgumentException('Укажите основание хранения непубличных контактных данных.');
   if(partner_duplicate($db,$v['name'],$v['locality'],$id))throw new InvalidArgumentException('Возможный дубль партнёра.');
   $db->prepare('UPDATE editorial_partners SET name=?,type=?,state=?,locality=?,contact_name=?,contact_details=?,contact_basis=?,public_url=?,purpose=?,note=? WHERE id=?')->execute([...array_values($v),$id]);
  }elseif($action==='partner-interaction'){
   $channel=field($input,'channel',30);$date=field($input,'occurred',10);$summary=field($input,'summary',24000);
   if(!isset(PARTNER_CHANNELS[$channel])||!quality_date($date)||$date>gmdate('Y-m-d')||$summary==='')throw new InvalidArgumentException('Заполните канал, прошедшую дату и результат общения.');
   $db->prepare('INSERT INTO partner_interactions(id,partner_id,channel,occurred,summary,created_at,editor_id) VALUES(?,?,?,?,?,?,?)')->execute([ident(),$id,$channel,$date,$summary,now_utc(),$editor]);
  }elseif(in_array($action,['partner-link','partner-unlink'],true)){
   $kind=field($input,'link_kind',30);$entity=field($input,'entity_id',160);
   if(!in_array($kind,['place','organization','author','inbox'],true))throw new InvalidArgumentException('Неизвестный тип связи.');
   if($action==='partner-link'){
    if(!partner_link_valid($db,$catalog,$kind,$entity))throw new InvalidArgumentException('Связанная запись не найдена.');
    $db->prepare('INSERT OR IGNORE INTO partner_links(partner_id,kind,entity_id) VALUES(?,?,?)')->execute([$id,$kind,$entity]);
   }else $db->prepare('DELETE FROM partner_links WHERE partner_id=? AND kind=? AND entity_id=?')->execute([$id,$kind,$entity]);
  }elseif(in_array($action,['partner-task-link','partner-task-unlink'],true)){
   $tid=field($input,'task_id',32);
   if($action==='partner-task-link'){task_get($db,$tid);$db->prepare('INSERT OR IGNORE INTO partner_tasks(partner_id,task_id) VALUES(?,?)')->execute([$id,$tid]);}
   else $db->prepare('DELETE FROM partner_tasks WHERE partner_id=? AND task_id=?')->execute([$id,$tid]);
  }else throw new InvalidArgumentException('Неизвестное действие.');
  $db->prepare('UPDATE editorial_partners SET version=version+1,updated_at=?,editor_id=? WHERE id=? AND version=?')->execute([now_utc(),$editor,$id,$version]);
  partner_audit($db,$id,$editor,$action,$version+1);$db->commit();
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function partner_task_new(PDO $db,int $editor,string $id,int $version,?array $catalog,array $input):string{
 // One transaction: do not leave orphan tasks if the link fails.
 $title=field($input,'title',2000);$pid=field($input,'place_id',160);$due=field($input,'due',10);
 if($title===''||($pid!==''&&!isset($catalog['places'][$pid]))||($due!==''&&!quality_date($due)))throw new InvalidArgumentException('Проверьте название, место и срок.');
 $db->beginTransaction();try{
  $r=partner_get($db,$id);if((int)$r['version']!==$version)throw new InvalidArgumentException('Карточка изменилась.');
  $tid=ident();$now=now_utc();
  $db->prepare("INSERT INTO editorial_tasks(id,place_id,kind,issue_key,title,base_sha,due,created_at,updated_at,editor_id) VALUES(?,?,'manual','',?,?,?,?,?,?)")->execute([$tid,$pid,$title,$catalog['sha']??'',$due,$now,$now,$editor]);
  task_audit($db,$tid,$editor,'created',null,task_get($db,$tid));
  $db->prepare('INSERT INTO partner_tasks(partner_id,task_id) VALUES(?,?)')->execute([$id,$tid]);
  $db->prepare('UPDATE editorial_partners SET version=version+1,updated_at=?,editor_id=? WHERE id=? AND version=?')->execute([$now,$editor,$id,$version]);
  partner_audit($db,$id,$editor,'task-created',$version+1);$db->commit();return $tid;
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function partner_list(PDO $db,string $type,string $state,string $search,int $page=1):array{
 $q=place_norm($search);$rows=[];$counts=array_fill_keys(array_keys(PARTNER_STATES),0);
 foreach($db->query('SELECT id,name,type,state,locality,purpose,updated_at FROM editorial_partners ORDER BY updated_at DESC,id DESC') as $r){
  $counts[$r['state']]++;
  if(($type!==''&&$r['type']!==$type)||($state!==''&&$r['state']!==$state)||($q!==''&&!str_contains(place_norm($r['name'].' '.$r['locality'].' '.$r['purpose']),$q)))continue;
  $rows[]=$r;
 }
 return ['counts'=>$counts,'total'=>count($rows),'rows'=>array_slice($rows,(max(1,$page)-1)*25,25)];
}
