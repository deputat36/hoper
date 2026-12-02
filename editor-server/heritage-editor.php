<?php
declare(strict_types=1);
const HERITAGE_KINDS=['people'=>'Историческая личность','timeline'=>'Историческое событие','articles'=>'Статья'];
const HERITAGE_RELATIONS=['lived_at'=>'Жил здесь','commemorated_at'=>'Памятное место','worked_at'=>'Работал здесь','created_at'=>'Создавал здесь','documented_at'=>'Связанные материалы','works_held_at'=>'Собрание произведений','built'=>'Построил здание'];
const HERITAGE_EVENTS=['foundation'=>'Основание','construction'=>'Строительство и создание','opening'=>'Открытие и освящение','use'=>'Изменение назначения','reconstruction'=>'Реконструкция','life'=>'Жизнь и творчество'];
const HERITAGE_PRECISION=['year'=>'Год','range'=>'Период','decade'=>'Десятилетие','day'=>'Точная дата','month'=>'Месяц'];
function heritage_migrate(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS heritage_drafts(id TEXT PRIMARY KEY,kind TEXT NOT NULL,entity_id TEXT NOT NULL,base_sha TEXT NOT NULL,previous TEXT,body TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,editor_id INTEGER NOT NULL REFERENCES editors(id)); CREATE TABLE IF NOT EXISTS heritage_audit(id INTEGER PRIMARY KEY,draft_id TEXT NOT NULL REFERENCES heritage_drafts(id),editor_id INTEGER NOT NULL REFERENCES editors(id),created_at TEXT NOT NULL,version INTEGER NOT NULL,action TEXT NOT NULL);");
}
function heritage_snapshot(?array $c):array{
 $c=place_snapshot($c);if(!isset($c['history']['people']['people'],$c['history']['timeline']['events'],$c['history']['articles']['articles']))throw new InvalidArgumentException('Обновите исторические реестры.');return $c;
}
function heritage_rows(array $c,string $kind):array{return $c['history'][$kind][$kind==='timeline'?'events':$kind]??[];}
function heritage_existing(array $c,string $kind,string $id):?array{foreach(heritage_rows($c,$kind) as $r)if($r['id']===$id)return $r;return null;}
function heritage_get(PDO $db,string $id):array{
 if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new InvalidArgumentException('Некорректный черновик.');
 $q=$db->prepare('SELECT * FROM heritage_drafts WHERE id=?');$q->execute([$id]);$r=$q->fetch();
 if(!$r)throw new InvalidArgumentException('Черновик не найден.');
 foreach(['previous','body'] as $k)$r[$k]=$r[$k]===null?null:json_decode($r[$k],true,512,JSON_THROW_ON_ERROR);return $r;
}
function heritage_new(PDO $db,int $editor,?array $catalog,array $input):string{
 $c=heritage_snapshot($catalog);$kind=field($input,'kind',20);$entity=field($input,'entity_id',160);
 if(!isset(HERITAGE_KINDS[$kind]))throw new InvalidArgumentException('Выберите тип материала.');
 $old=$entity===''?null:heritage_existing($c,$kind,$entity);
 if($entity!==''&&!$old)throw new InvalidArgumentException('Запись отсутствует.');
 $id=ident();if(!$old)$entity=['people'=>'person','timeline'=>'hist','articles'=>'article'][$kind].'-editor-'.substr($id,0,20);
 $record=$old??['id'=>$entity];
 if($kind==='people'){$record['aliases']=$record['aliases']??[];$record['links']=$record['links']??[];}
 if($kind==='articles'){foreach(['personIds','historyIds','routeIds','sections'] as $k)$record[$k]=$record[$k]??[];}
 $body=['record'=>$record,'note'=>'','confirmed'=>false];$now=now_utc();$db->beginTransaction();
 try{
  $db->prepare('INSERT INTO heritage_drafts(id,kind,entity_id,base_sha,previous,body,created_at,updated_at,editor_id) VALUES(?,?,?,?,?,?,?,?,?)')->execute([$id,$kind,$entity,$c['sha'],$old===null?null:json_encode($old,JSON_THROW_ON_ERROR),json_encode($body,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),$now,$now,$editor]);
  $db->prepare('INSERT INTO heritage_audit(draft_id,editor_id,created_at,version,action) VALUES(?,?,?,?,?)')->execute([$id,$editor,$now,1,'created']);$db->commit();return $id;
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function heritage_ids(array $input,string $key,int $limit=100):array{
 $a=$input[$key]??[];
 if(!is_array($a)||count($a)>$limit)throw new InvalidArgumentException('Некорректный список.');
 foreach($a as $v)if(!is_string($v)||!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',$v))throw new InvalidArgumentException('Некорректный идентификатор.');
 return array_values(array_unique($a));
}
function heritage_fact(array $c,string $pid,string $key):array{
 $f=$c['visits']['places'][$pid]['facts'][$key]??null;
 if(!isset($c['places'][$pid],PLACE_FIELDS[$key])||!$f||empty($f['text'])||!isset($c['visits']['sources'][$f['source']??'']))throw new InvalidArgumentException('Нет опубликованного подтверждения для выбранного места и факта.');
 return $f;
}
function heritage_refs(array $input):array{
 $places=$input['ref_place']??[];$keys=$input['ref_fact']??[];
 if(!is_array($places)||!is_array($keys)||count($places)!==count($keys)||count($places)>12)throw new InvalidArgumentException('Проверьте ссылки на факты.');
 $refs=[];foreach($places as $i=>$pid){
  $key=$keys[$i]??null;if(!is_string($pid)||!is_string($key))throw new InvalidArgumentException('Некорректная ссылка.');
  if($pid===''&&$key==='')continue;
  if($pid===''||!isset(PLACE_FIELDS[$key]))throw new InvalidArgumentException('Выберите место и факт.');
  $refs[]=['placeId'=>$pid,'fact'=>$key];
 }return $refs;
}
function heritage_mutate(PDO $db,int $editor,string $id,int $version,string $action,array $input):void{
 $db->beginTransaction();
 try{
  $r=heritage_get($db,$id);if((int)$r['version']!==$version)throw new InvalidArgumentException('Черновик изменился.');
  $b=$r['body'];$v=$b['record'];$kind=$r['kind'];
  if($action==='heritage-header'){
   $b['note']=field($input,'note',40000);$b['confirmed']=false;
   if($kind==='people'){
    foreach(['name','role','summary'] as $k)$v[$k]=field($input,$k,12000);
    $v['aliases']=array_values(array_unique(array_filter(array_map('trim',preg_split('/\R/u',field($input,'aliases',8000))?:[]),fn($s)=>$s!=='')));
   }elseif($kind==='timeline'){
    foreach(['title','placeId','fact','kind','precision'] as $k)$v[$k]=field($input,$k,1000);
    $year=field($input,'year',4);$end=field($input,'endYear',4);
    $v['year']=ctype_digit($year)?(int)$year:0;unset($v['endYear'],$v['date']);
    if(in_array($v['precision'],['range','decade'],true))$v['endYear']=ctype_digit($end)?(int)$end:0;
    if(in_array($v['precision'],['day','month'],true))$v['date']=field($input,'date',10);
   }else{
    foreach(['title','summary','category'] as $k)$v[$k]=field($input,$k,12000);
    foreach(['personIds','historyIds','routeIds'] as $k)$v[$k]=heritage_ids($input,$k);
    $cover=field($input,'coverPlaceId',160);unset($v['coverPlaceId']);if($cover!=='')$v['coverPlaceId']=$cover;
   }
  }elseif($action==='heritage-link'&&$kind==='people'){
   if(count($v['links'])>=30)throw new InvalidArgumentException('Не более 30 связей.');
   $link=['placeId'=>field($input,'placeId',160),'kind'=>field($input,'relation',60),'fact'=>field($input,'fact',60)];
   if(!isset(HERITAGE_RELATIONS[$link['kind']],PLACE_FIELDS[$link['fact']])||$link['placeId']==='')throw new InvalidArgumentException('Выберите место, тип связи и факт.');
   $v['links'][]=$link;$b['confirmed']=false;
  }elseif($action==='heritage-section'&&$kind==='articles'){
   $index=filter_var($input['index']??null,FILTER_VALIDATE_INT);
   if($index===false||$index===null||$index<0||$index>count($v['sections'])||$index>=20)throw new InvalidArgumentException('Некорректный раздел.');
   $v['sections'][$index]=['heading'=>field($input,'heading',1000),'text'=>field($input,'text',30000),'facts'=>heritage_refs($input)];$b['confirmed']=false;
  }elseif(in_array($action,['heritage-remove','heritage-move-up','heritage-move-down'],true)&&$kind!=='timeline'){
   $key=$kind==='people'?'links':'sections';$index=filter_var($input['index']??null,FILTER_VALIDATE_INT);
   if($index===false||$index===null||!isset($v[$key][$index]))throw new InvalidArgumentException('Элемент отсутствует.');
   if($action==='heritage-remove')array_splice($v[$key],$index,1);
   else{$other=$index+($action==='heritage-move-up'?-1:1);if(!isset($v[$key][$other]))throw new InvalidArgumentException('Нельзя переместить элемент.');[$v[$key][$index],$v[$key][$other]]=[$v[$key][$other],$v[$key][$index]];}
   $b['confirmed']=false;
  }elseif($action==='heritage-confirm'){$b['confirmed']=($input['confirmed']??'')==='1';}
  else throw new InvalidArgumentException('Неизвестное действие.');
  $b['record']=$v;$now=now_utc();$q=$db->prepare('UPDATE heritage_drafts SET body=?,version=version+1,updated_at=?,editor_id=? WHERE id=? AND version=?');
  $q->execute([json_encode($b,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),$now,$editor,$id,$version]);if($q->rowCount()!==1)throw new InvalidArgumentException('Конфликт изменения.');
  $db->prepare('INSERT INTO heritage_audit(draft_id,editor_id,created_at,version,action) VALUES(?,?,?,?,?)')->execute([$id,$editor,$now,$version+1,$action]);$db->commit();
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function heritage_patch(array $r,?array $catalog,bool $requireConfirmation=true):array{
 $c=heritage_snapshot($catalog);$kind=$r['kind'];$v=$r['body']['record'];
 if($r['base_sha']!==$c['sha']||heritage_existing($c,$kind,$r['entity_id'])!==$r['previous'])throw new InvalidArgumentException('Каталог изменился. Создайте новый черновик после сверки.');
 if($requireConfirmation&&!$r['body']['confirmed'])throw new InvalidArgumentException('Подтвердите сведения.');
 if($kind==='people'){
  if(empty($v['name'])||empty($v['role'])||empty($v['summary'])||empty($v['links']))throw new InvalidArgumentException('Заполните имя, роль, описание и хотя бы одну связь.');
  $seen=[];foreach($v['links'] as $l){
   $pid=$l['placeId'];$key=$pid.'|'.$l['kind'];if(isset($seen[$key])||!isset(HERITAGE_RELATIONS[$l['kind']],$c['places'][$pid]))throw new InvalidArgumentException('Повторная или некорректная связь.');$seen[$key]=true;
   if(isset($l['fact']))heritage_fact($c,$pid,$l['fact']);
   else{
    $f=$l['evidence']??[];$sid=$f['source']??'';
    if(empty($f['text'])||(!isset($c['visits']['sources'][$sid])&&!isset($c['history']['people']['sources'][$sid])))throw new InvalidArgumentException('Исходное подтверждение связи отсутствует.');
   }
  }
  foreach(heritage_rows($c,$kind) as $old)if($old['id']!==$v['id']&&place_norm($old['name'])===place_norm($v['name']))throw new InvalidArgumentException('Возможный дубль личности.');
 }elseif($kind==='timeline'){
  if(empty($v['title'])||!isset(HERITAGE_EVENTS[$v['kind']??''],HERITAGE_PRECISION[$v['precision']??'']))throw new InvalidArgumentException('Заполните вид, заголовок и точность даты.');
  $f=heritage_fact($c,$v['placeId']??'',$v['fact']??'');$year=$v['year']??0;$precision=$v['precision'];
  if(!is_int($year)||$year<1||$year>2026||!str_contains($f['text'],(string)$year))throw new InvalidArgumentException('Год должен быть подтверждён опубликованным фактом (до 2026 включительно).');
  if(in_array($precision,['range','decade'],true)){
   $end=$v['endYear']??0;if($end<=$year||$end>2026||($precision==='decade'&&($year%10!==0||$end!==$year+9))||($precision==='range'&&!str_contains($f['text'],(string)$end)))throw new InvalidArgumentException('Проверьте подтверждённый период.');
  }elseif(in_array($precision,['day','month'],true)){
   $date=$v['date']??'';$iso=$precision==='month'?$date.'-01':$date;
   if(!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$iso)||!checkdate((int)substr($iso,5,2),(int)substr($iso,8,2),(int)substr($iso,0,4))||(int)substr($iso,0,4)!==$year)throw new InvalidArgumentException('Проверьте дату.');
  }
  foreach(heritage_rows($c,$kind) as $old)if($old['id']!==$v['id']&&$old['placeId']===$v['placeId']&&$old['year']===$year&&place_norm($old['title'])===place_norm($v['title']))throw new InvalidArgumentException('Возможный дубль события.');
 }else{
  if(empty($v['title'])||empty($v['summary'])||empty($v['category'])||empty($v['sections']))throw new InvalidArgumentException('Заполните заголовок, описание, категорию и разделы.');
  $seen=[];$linked=[];
  foreach($v['sections'] as $s){
   if(empty($s['heading'])||empty($s['text']))throw new InvalidArgumentException('Заполните раздел статьи.');
   foreach($s['facts'] as $ref){
    $pid=$ref['placeId'];heritage_fact($c,$pid,$ref['fact']);$k=$pid.'|'.$ref['fact'];if(isset($seen[$k]))throw new InvalidArgumentException('Один факт не следует повторять в разных разделах.');$seen[$k]=true;$linked[$pid]=true;
   }
  }
  if(!$linked)throw new InvalidArgumentException('Нужен хотя бы один подтверждённый факт.');
  foreach($v['personIds'] as $id){$p=heritage_existing($c,'people',$id);if(!$p||!array_intersect(array_keys($linked),array_column($p['links'],'placeId')))throw new InvalidArgumentException('Личность не связана с местами статьи.');}
  foreach($v['historyIds'] as $id){$e=heritage_existing($c,'timeline',$id);if(!$e||!isset($linked[$e['placeId']]))throw new InvalidArgumentException('Историческое событие не связано со статьёй.');}
  foreach($v['routeIds'] as $id){$ok=false;foreach($c['routes']??[] as $route)if($route['id']===$id&&!empty($route['published'])&&array_intersect($route['stops'],array_keys($linked)))$ok=true;if(!$ok)throw new InvalidArgumentException('Маршрут не опубликован или не связан со статьёй.');}
  if(isset($v['coverPlaceId'])){$p=$v['coverPlaceId'];$cover=$c['places'][$p]['cover']??null;if(!isset($linked[$p])||empty($cover['src'])||empty($cover['source'])||empty($cover['licenseUrl'])||empty($cover['author']))throw new InvalidArgumentException('Обложка должна быть подтверждённой фотографией связанного места.');}
 }
 if($v===$r['previous'])throw new InvalidArgumentException('Нет изменений для выпуска.');
 return ['schema'=>'prikhoperye-heritage-patch-v1','base'=>$c['sha'],'kind'=>$kind,'previous'=>$r['previous'],'record'=>$v];
}
