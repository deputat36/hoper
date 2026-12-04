<?php
declare(strict_types=1);
// Events and routes share private versioned drafts; only events have an importer here.
function plan_migrate(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS plan_drafts(id TEXT PRIMARY KEY,kind TEXT NOT NULL,entity_id TEXT NOT NULL,base_sha TEXT NOT NULL,previous TEXT,body TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,editor_id INTEGER NOT NULL REFERENCES editors(id)); CREATE TABLE IF NOT EXISTS plan_audit(id INTEGER PRIMARY KEY,draft_id TEXT NOT NULL REFERENCES plan_drafts(id),editor_id INTEGER NOT NULL REFERENCES editors(id),created_at TEXT NOT NULL,version INTEGER NOT NULL,action TEXT NOT NULL);");
}
function plan_snapshot(?array $c):array{
 $c=place_snapshot($c);
 if(!isset($c['events']['events'],$c['events']['occurrences'],$c['routes']))throw new InvalidArgumentException('Обновите каталог маршрутов и афиши.');
 return $c;
}
function plan_existing(array $c,string $kind,string $id):?array{
 foreach($kind==='event'?$c['events']['occurrences']:$c['routes'] as $r)if($r['id']===$id)return $kind==='event'?['occurrence'=>$r,'event'=>$c['events']['events'][$r['eventId']]]:$r;
 return null;
}
function plan_get(PDO $db,string $id):array{
 if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new InvalidArgumentException('Некорректный черновик.');
 $q=$db->prepare('SELECT * FROM plan_drafts WHERE id=?');$q->execute([$id]);$r=$q->fetch();
 if(!$r)throw new InvalidArgumentException('Черновик не найден.');
 foreach(['body','previous'] as $k)$r[$k]=$r[$k]===null?null:json_decode($r[$k],true,512,JSON_THROW_ON_ERROR);
 return $r;
}
function plan_new(PDO $db,int $editor,?array $catalog,array $input):string{
 $c=plan_snapshot($catalog);$kind=field($input,'kind',20);$entity=field($input,'entity_id',160);
 if(!in_array($kind,['event','route'],true))throw new InvalidArgumentException('Выберите тип.');
 $old=$entity!==''?plan_existing($c,$kind,$entity):null;
 if($entity!==''&&!$old)throw new InvalidArgumentException('Запись не найдена.');
 $id=ident();if(!$old)$entity=$kind.'-editor-'.substr($id,0,20);
 $record=$old??[];
 if($kind==='route'){$record['stops']=$record['stops']??[];$record['timing']=[];}
 $body=['record'=>$record,'note'=>'','confirmed'=>false];
 $now=now_utc();$db->beginTransaction();
 try{
  $db->prepare('INSERT INTO plan_drafts(id,kind,entity_id,base_sha,previous,body,created_at,updated_at,editor_id) VALUES(?,?,?,?,?,?,?,?,?)')->execute([$id,$kind,$entity,$c['sha'],$old===null?null:json_encode($old,JSON_THROW_ON_ERROR),json_encode($body,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),$now,$now,$editor]);
  $db->prepare('INSERT INTO plan_audit(draft_id,editor_id,created_at,version,action) VALUES(?,?,?,?,?)')->execute([$id,$editor,$now,1,'created']);$db->commit();return $id;
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function plan_save(PDO $db,int $editor,string $id,int $version,array $input,?array $catalog=null):void{
 $db->beginTransaction();
 try{
  $r=plan_get($db,$id);if((int)$r['version']!==$version)throw new InvalidArgumentException('Черновик изменился.');
  $record=$r['body']['record'];
  if($r['kind']==='event'){
   $eventId=$r['previous']['occurrence']['eventId']??field($input,'event_id',160);
   if($eventId==='')$eventId='series-editor-'.substr($id,0,20);
   $age=field($input,'age',3);
   if(!in_array($age,['','0','6','12','16','18'],true))throw new InvalidArgumentException('Некорректная возрастная категория.');
   $venue=field($input,'venueId',160);
   $offset=($catalog['places'][$venue]['region']??'')==='Саратовская область'?'+04:00':'+03:00';
   $localTime=function(string $key)use($input,$offset):string{
    $v=field($input,$key,16);
    if($v==='')return '';
    if(!preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/D',$v))throw new InvalidArgumentException('Проверьте время.');
    return $v.':00'.$offset;
   };
   $record=['event'=>['title'=>field($input,'title',1000),'kind'=>field($input,'event_kind',200),'minimumAge'=>$age===''?null:(int)$age],
   'occurrence'=>['id'=>$r['entity_id'],'eventId'=>$eventId,'venueId'=>$venue,'start'=>$localTime('start_local'),'end'=>$localTime('end_local')?:null,'status'=>field($input,'status',20),'source'=>['url'=>field($input,'url',3000),'label'=>field($input,'label',1000),'checked'=>field($input,'checked',10)]]];
  }else{
   foreach(['name','area','summary','visit'] as $k)$record[$k]=field($input,$k,12000);
   $stops=$input['stops']??[];$minutes=$input['minutes']??[];
   if(!is_array($stops)||!is_array($minutes)||count($stops)>30||count($stops)!==count($minutes))throw new InvalidArgumentException('Проверьте остановки.');
   $record['stops']=[];$record['timing']=[];
   foreach($stops as $i=>$pid){
    if(!is_string($pid)||!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',$pid)||in_array($pid,$record['stops'],true))throw new InvalidArgumentException('Некорректная или повторная остановка.');
    $m=$minutes[$i]??null;
    if(!is_string($m)||($m!==''&&(!ctype_digit($m)||(int)$m<1||(int)$m>1440)))throw new InvalidArgumentException('Время остановки: от 1 до 1440 минут или пусто.');
    $record['stops'][]=$pid;$record['timing'][$pid]=$m===''?null:(int)$m;
   }
   $record['reviewSource']=['label'=>field($input,'label',1000),'url'=>field($input,'url',3000),'checked'=>field($input,'checked',10)];
  }
  $body=['record'=>$record,'note'=>field($input,'note',40000),'confirmed'=>($input['confirmed']??'')==='1'];
  $now=now_utc();$q=$db->prepare('UPDATE plan_drafts SET body=?,version=version+1,updated_at=?,editor_id=? WHERE id=? AND version=?');$q->execute([json_encode($body,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),$now,$editor,$id,$version]);
  if($q->rowCount()!==1)throw new InvalidArgumentException('Конфликт изменения.');
  $db->prepare('INSERT INTO plan_audit(draft_id,editor_id,created_at,version,action) VALUES(?,?,?,?,?)')->execute([$id,$editor,$now,$version+1,'saved']);$db->commit();
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function plan_date(string $s):bool{return preg_match('/^\d{4}-\d{2}-\d{2}$/D',$s)&&checkdate((int)substr($s,5,2),(int)substr($s,8,2),(int)substr($s,0,4));}
function plan_time(string $s):bool{
 return preg_match('/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d\+0[34]:00$/D',$s)&&plan_date(substr($s,0,10));
}
function plan_source(array $s):bool{return !empty($s['label'])&&media_https($s['url']??'')&&plan_date($s['checked']??'')&&$s['checked']<=gmdate('Y-m-d');}
function plan_patch(array $r,?array $catalog):array{
 $c=plan_snapshot($catalog);if($r['base_sha']!==$c['sha']||plan_existing($c,$r['kind'],$r['entity_id'])!==$r['previous'])throw new InvalidArgumentException('Каталог изменился. Нужна повторная сверка.');
 if(!$r['body']['confirmed'])throw new InvalidArgumentException('Подтвердите проверку сведений.');
 $v=$r['body']['record'];
 if($r['kind']==='event'){
  $s=$v['occurrence']??[];$e=$v['event']??[];
  if(empty($e['title'])||empty($e['kind'])||!isset($c['places'][$s['venueId']??''])||!plan_time($s['start']??'')||(!empty($s['end'])&&(!plan_time($s['end'])||$s['end']<=$s['start']))||!in_array($s['status']??'',['scheduled','cancelled','postponed'],true)||!plan_source($s['source']??[]))throw new InvalidArgumentException('Проверьте название, площадку, время, статус и источник.');
  $offset=($c['places'][$s['venueId']]['region']??'')==='Саратовская область'?'+04:00':'+03:00';
  if(!str_ends_with($s['start'],$offset)||($s['end']!==null&&!str_ends_with($s['end'],$offset)))throw new InvalidArgumentException('Часовой пояс не соответствует площадке.');
  if(!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',$s['eventId']))throw new InvalidArgumentException('Некорректная серия.');
  $series=$c['events']['events'][$s['eventId']]??null;
  if($series===null){
   if($s['eventId']!=='series-editor-'.substr($r['id'],0,20))throw new InvalidArgumentException('Выбранная серия отсутствует.');
   foreach($c['events']['events'] as $other)if(place_norm($other['title'])===place_norm($e['title'])&&place_norm($other['kind'])===place_norm($e['kind']))throw new InvalidArgumentException('Возможный дубль мероприятия. Выберите существующую серию.');
  }
  if($series!==null&&$series!==$e)throw new InvalidArgumentException('Общие сведения серии нельзя менять из отдельного сеанса.');
  foreach($c['events']['occurrences'] as $o)if($o['id']!==$s['id']&&$o['eventId']===$s['eventId']&&$o['venueId']===$s['venueId']&&strtotime($o['start'])===strtotime($s['start']))throw new InvalidArgumentException('Такой сеанс уже существует.');
  return ['schema'=>'prikhoperye-event-patch-v1','base'=>$c['sha'],'previous'=>$r['previous'],'record'=>$v];
 }
 if(empty($v['name'])||empty($v['area'])||empty($v['summary'])||empty($v['visit'])||count($v['stops']??[])<2||!plan_source($v['reviewSource']??[]))throw new InvalidArgumentException('Заполните описание, минимум две остановки и источник.');
 foreach($v['stops'] as $pid)if(!isset($c['places'][$pid]))throw new InvalidArgumentException('Остановка отсутствует в каталоге.');
 // Route package is review-only: no fabricated travel time or navigation points.
 return ['schema'=>'prikhoperye-route-review-v1','base'=>$c['sha'],'id'=>$r['entity_id'],'previous'=>$r['previous'],'proposal'=>array_intersect_key($v,array_flip(['name','area','summary','visit','stops','timing','reviewSource']))];
}
