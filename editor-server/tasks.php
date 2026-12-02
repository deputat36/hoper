<?php
declare(strict_types=1);
// Persistent editorial tasks are not published facts and never change the public catalogue.
const TASK_STATES=['open'=>'К выполнению','working'=>'В работе','waiting'=>'Ожидает ответа','review'=>'На проверке','done'=>'Исследование завершено','deferred'=>'Отложено','not-applicable'=>'Не применимо'];
const TASK_PRIORITY=['low'=>'Низкий','normal'=>'Обычный','high'=>'Высокий'];
const TASK_KINDS=['missing'=>'Недостающие сведения','source'=>'Источник','stale'=>'Актуализация','map'=>'Координаты','access'=>'Доступ','photo'=>'Фотографии','profile'=>'Тип объекта','manual'=>'Другое'];
function task_migrate(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS editorial_tasks(id TEXT PRIMARY KEY,place_id TEXT NOT NULL,kind TEXT NOT NULL,issue_key TEXT NOT NULL,title TEXT NOT NULL,base_sha TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'open',priority TEXT NOT NULL DEFAULT 'normal',due TEXT NOT NULL DEFAULT '',result TEXT NOT NULL DEFAULT '',source_url TEXT NOT NULL DEFAULT '',checked TEXT NOT NULL DEFAULT '',version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,editor_id INTEGER NOT NULL REFERENCES editors(id));
 CREATE UNIQUE INDEX IF NOT EXISTS task_issue_unique ON editorial_tasks(place_id,kind,issue_key) WHERE kind<>'manual';
 CREATE INDEX IF NOT EXISTS task_state_due ON editorial_tasks(state,due,updated_at);
 CREATE TABLE IF NOT EXISTS editorial_task_audit(id INTEGER PRIMARY KEY,task_id TEXT NOT NULL REFERENCES editorial_tasks(id),editor_id INTEGER NOT NULL REFERENCES editors(id),created_at TEXT NOT NULL,action TEXT NOT NULL,previous_json TEXT NOT NULL,next_json TEXT NOT NULL);");
}
function task_get(PDO $db,string $id):array{
 if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new InvalidArgumentException('Некорректная задача.');
 $q=$db->prepare('SELECT * FROM editorial_tasks WHERE id=?');$q->execute([$id]);$r=$q->fetch();
 if(!$r)throw new InvalidArgumentException('Задача отсутствует.');
 return $r;
}
function task_audit(PDO $db,string $id,int $editor,string $action,?array $old,array $next):void{
 $db->prepare('INSERT INTO editorial_task_audit(task_id,editor_id,created_at,action,previous_json,next_json) VALUES(?,?,?,?,?,?)')->execute([$id,$editor,now_utc(),$action,json_encode($old,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),json_encode($next,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE)]);
}
function task_new(PDO $db,int $editor,?array $catalog,array $input):string{
 $pid=field($input,'place_id',160);$kind=field($input,'kind',30);$key=field($input,'issue_key',80);$title=field($input,'title',2000);
 if(!isset(TASK_KINDS[$kind]))throw new InvalidArgumentException('Выберите тип задачи.');
 if($pid!==''&&!isset($catalog['places'][$pid]))throw new InvalidArgumentException('Выберите существующее место.');
 if($kind!=='manual'){
  if(!$catalog||field($input,'catalog_sha',40)!==$catalog['sha']||$pid==='')throw new InvalidArgumentException('Обновите центр качества.');
  $found=null;
  foreach(quality_rows($catalog,gmdate('Y-m-d')) as $r)if($r['id']===$pid)foreach($r['issues'] as $i)if($i['kind']===$kind&&$i['key']===$key)$found=$i;
  if(!$found)throw new InvalidArgumentException('Эта задача больше не присутствует в текущей проверке.');
  $title=$found['label'];$priority=$found['weight']>=3?'high':'normal';
 }else{
  $key='';$priority='normal';if($title==='')throw new InvalidArgumentException('Введите название задачи.');
 }
 $db->beginTransaction();try{
  if($kind!=='manual'){
   $q=$db->prepare('SELECT id FROM editorial_tasks WHERE place_id=? AND kind=? AND issue_key=?');$q->execute([$pid,$kind,$key]);$old=$q->fetchColumn();
   if($old){$db->commit();return $old;}
  }
  $id=ident();$now=now_utc();
  $db->prepare('INSERT INTO editorial_tasks(id,place_id,kind,issue_key,title,base_sha,priority,created_at,updated_at,editor_id) VALUES(?,?,?,?,?,?,?,?,?,?)')->execute([$id,$pid,$kind,$key,$title,$catalog['sha']??'',$priority,$now,$now,$editor]);
  task_audit($db,$id,$editor,'created',null,task_get($db,$id));$db->commit();return $id;
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function task_save(PDO $db,int $editor,string $id,int $version,array $input):void{
 $db->beginTransaction();try{
  $r=task_get($db,$id);if((int)$r['version']!==$version)throw new InvalidArgumentException('Задача уже изменена. Обновите страницу.');
  $state=field($input,'state',30);$priority=field($input,'priority',20);$due=field($input,'due',10);$result=field($input,'result',40000);$url=field($input,'source_url',3000);$checked=field($input,'checked',10);
  if(!isset(TASK_STATES[$state],TASK_PRIORITY[$priority])||($due!==''&&!quality_date($due))||($checked!==''&&(!quality_date($checked)||$checked>gmdate('Y-m-d')))||($url!==''&&!media_https($url)))throw new InvalidArgumentException('Проверьте статус, приоритет, даты и ссылку HTTPS.');
  if(in_array($state,['review','done','not-applicable'],true)&&($result===''||$checked===''))throw new InvalidArgumentException('Запишите результат исследования и дату проверки.');
  if(in_array($state,['waiting','deferred'],true)&&($result===''||$due===''))throw new InvalidArgumentException('Укажите причину ожидания и дату следующего действия.');
  if($state==='not-applicable'&&$r['kind']==='manual')throw new InvalidArgumentException('Для ручной задачи используйте завершение или откладывание.');
  $q=$db->prepare('UPDATE editorial_tasks SET state=?,priority=?,due=?,result=?,source_url=?,checked=?,version=version+1,updated_at=?,editor_id=? WHERE id=? AND version=?');
  $q->execute([$state,$priority,$due,$result,$url,$checked,now_utc(),$editor,$id,$version]);
  if($q->rowCount()!==1)throw new InvalidArgumentException('Конфликт изменения.');
  task_audit($db,$id,$editor,'saved',$r,task_get($db,$id));$db->commit();
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function task_index(PDO $db):array{
 $out=[];foreach($db->query("SELECT id,place_id,kind,issue_key,state,due FROM editorial_tasks WHERE kind<>'manual'") as $r)$out[$r['place_id']][$r['kind']][$r['issue_key']]=$r;return $out;
}
function task_list(PDO $db,?array $catalog,string $state,string $search,string $today,int $page=1,string $owner='',int $editor=0):array{
 $rows=[];$counts=array_fill_keys(array_keys(TASK_STATES),0);$counts['due']=0;$q=place_norm($search);
 $hasAssignments=(bool)$db->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='task_assignments'")->fetchColumn();
 $sql=$hasAssignments?"SELECT t.*,a.assignee_id,a.seen_at,e.login assignee_login,e.enabled assignee_enabled,COALESCE(x.role,'editor') assignee_role FROM editorial_tasks t LEFT JOIN task_assignments a ON a.task_id=t.id LEFT JOIN editors e ON e.id=a.assignee_id LEFT JOIN editor_access x ON x.editor_id=e.id":"SELECT *,NULL assignee_id,NULL seen_at,NULL assignee_login,NULL assignee_enabled,NULL assignee_role FROM editorial_tasks";
 foreach($db->query($sql." ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,CASE WHEN due='' THEN '9999-12-31' ELSE due END,updated_at DESC,id DESC") as $r){
  if($owner==='mine'&&(int)$r['assignee_id']!==$editor||$owner==='unread'&&((int)$r['assignee_id']!==$editor||$r['seen_at']!=='')||$owner==='unassigned'&&$r['assignee_id']!==null||$owner==='unavailable'&&($r['assignee_id']===null||$r['assignee_enabled']&&$r['assignee_role']==='editor'))continue;
  $r['place_name']=$catalog['places'][$r['place_id']]['name']??$r['place_id'];
  $r['is_due']=$r['due']!==''&&$r['due']<=$today&&(!in_array($r['state'],['done','not-applicable'],true)||$r['due']>$r['checked']);
  $counts[$r['state']]++;if($r['is_due'])$counts['due']++;
  if($state!==''&&($state==='due'?!$r['is_due']:$r['state']!==$state))continue;
  if($q!==''&&!str_contains(place_norm($r['title'].' '.$r['place_name']),$q))continue;
  $rows[]=$r;
 }
 return ['counts'=>$counts,'total'=>count($rows),'rows'=>array_slice($rows,(max(1,$page)-1)*25,25)];
}
