<?php
declare(strict_types=1);
// Server-side private drafts. Only the explicit release builder emits public fields.
const PLACE_CATEGORIES=['nature'=>'Природа','museums'=>'Музеи','history'=>'История','culture'=>'Культура','leisure'=>'Досуг','stay'=>'Ночлег'];
const PLACE_REGIONS=['Воронежская область','Тамбовская область','Саратовская область','Волгоградская область'];
const PLACE_ACCESS=['outdoor'=>'На открытом воздухе','schedule'=>'По расписанию','booking'=>'По записи','restricted'=>'Особый режим','verify'=>'Уточняется'];
const PLACE_LODGING=['hotel'=>'Гостиница','guesthouse'=>'Гостевой дом','base'=>'База отдыха'];
const PLACE_FIELDS=['format'=>'Формат визита','exhibition'=>'Экспозиция','hours'=>'Режим работы','tickets'=>'Билеты','booking'=>'Запись','duration'=>'Продолжительность','accessibility'=>'Доступность','age'=>'Возраст','start'=>'Начало маршрута','distance'=>'Протяжённость','terrain'=>'Характер пути','season'=>'Сезон','permit'=>'Разрешение','restrictions'=>'Ограничения','equipment'=>'Снаряжение','period'=>'Датировка','heritage'=>'Охранный статус','interior'=>'Вход внутрь','services'=>'Богослужения','viewpoint'=>'Откуда смотреть','program'=>'Программа','audience'=>'Для кого','location'=>'Где искать','parking'=>'Парковка','swimming'=>'Статус купания','facilities'=>'Что есть на месте','rooms'=>'Размещение','checkin'=>'Заезд и выезд','pets'=>'С животными','food'=>'Питание','price'=>'Стоимость','arrival'=>'Подъезд','contacts'=>'Контакты','protectedArea'=>'Площадь памятника природы','interiorDetails'=>'Исторический интерьер'];
function place_migrate(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS place_drafts(id TEXT PRIMARY KEY,mode TEXT NOT NULL,place_id TEXT NOT NULL,base_sha TEXT NOT NULL,body TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,editor_id INTEGER NOT NULL REFERENCES editors(id));
 CREATE TABLE IF NOT EXISTS place_draft_audit(id INTEGER PRIMARY KEY,draft_id TEXT NOT NULL REFERENCES place_drafts(id),editor_id INTEGER NOT NULL REFERENCES editors(id),created_at TEXT NOT NULL,action TEXT NOT NULL,version INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS place_draft_materials(draft_id TEXT NOT NULL REFERENCES place_drafts(id),inbox_id TEXT NOT NULL REFERENCES inbox(id),linked_at TEXT NOT NULL,editor_id INTEGER NOT NULL REFERENCES editors(id),PRIMARY KEY(draft_id,inbox_id));
 CREATE INDEX IF NOT EXISTS draft_materials_inbox ON place_draft_materials(inbox_id);
 CREATE TABLE IF NOT EXISTS place_draft_archive(draft_id TEXT PRIMARY KEY REFERENCES place_drafts(id),archived_at TEXT NOT NULL,editor_id INTEGER NOT NULL REFERENCES editors(id));");
}
function place_snapshot(?array $c):array{
 if(!$c||!isset($c['visits']['places'],$c['visits']['sources']))throw new InvalidArgumentException('Обновите каталог и подтверждённые сведения.');
 return $c;
}
function place_draft(PDO $db,string $id):array{
 if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new InvalidArgumentException('Некорректный черновик.');
 $q=$db->prepare('SELECT * FROM place_drafts WHERE id=?');$q->execute([$id]);$r=$q->fetch();
 if(!$r)throw new InvalidArgumentException('Черновик не найден.');
 $r['body']=json_decode($r['body'],true,512,JSON_THROW_ON_ERROR);$q=$db->prepare('SELECT 1 FROM place_draft_archive WHERE draft_id=?');$q->execute([$id]);$r['archived']=(bool)$q->fetchColumn();return $r;
}
function place_draft_new(PDO $db,int $editor,?array $catalog,array $input):string{
 $c=place_snapshot($catalog);$mode=field($input,'mode',12);
 if(!in_array($mode,['new','edit'],true))throw new InvalidArgumentException('Выберите режим.');
 $id=ident();$pid=field($input,'place_id',160);$inboxId=field($input,'inbox_id',32);
 if($mode==='edit'&&!isset($c['places'][$pid]))throw new InvalidArgumentException('Выберите существующее место.');
 if($mode==='new')$pid='place-'.substr($id,0,16);
 $b=['place'=>[],'facts'=>[],'note'=>'','previous'=>$mode==='edit'?($c['visits']['places'][$pid]['facts']??[]):[],'identity'=>$mode==='edit'?array_intersect_key($c['places'][$pid],array_flip(['name','locality','area','region','category'])):[]];
 $now=now_utc();$db->beginTransaction();
 try{
  if($inboxId!==''){
   $material=place_material($db,$inboxId);
   if($material['state']==='rejected')throw new InvalidArgumentException('Отклонённый материал нельзя использовать без повторной проверки.');
   if($mode==='edit'&&$material['place_id']!==''&&$material['place_id']!==$pid)throw new InvalidArgumentException('Материал относится к другому месту.');
   if($mode==='new'&&$material['place_id']!=='')throw new InvalidArgumentException('У материала уже есть место в каталоге.');
   if($mode==='new')$b['place']['name']=$material['place_name'];
   $q=$db->prepare('SELECT d.id FROM place_drafts d JOIN place_draft_materials m ON m.draft_id=d.id LEFT JOIN place_draft_archive a ON a.draft_id=d.id WHERE m.inbox_id=? AND a.draft_id IS NULL AND (d.place_id=? OR d.mode=?) ORDER BY d.updated_at DESC LIMIT 1');
   $q->execute([$inboxId,$pid,$mode==='new'?'new':'__none__']);
   if($existing=$q->fetchColumn()){$db->commit();return $existing;}
  }
  $db->prepare('INSERT INTO place_drafts(id,mode,place_id,base_sha,body,created_at,updated_at,editor_id) VALUES(?,?,?,?,?,?,?,?)')->execute([$id,$mode,$pid,$c['sha'],json_encode($b,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),$now,$now,$editor]);
  $db->prepare('INSERT INTO place_draft_audit(draft_id,editor_id,created_at,action,version) VALUES(?,?,?,?,?)')->execute([$id,$editor,$now,'created',1]);
  if($inboxId!=='')$db->prepare('INSERT INTO place_draft_materials VALUES(?,?,?,?)')->execute([$id,$inboxId,$now,$editor]);
  $db->commit();return $id;
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function place_mutate(PDO $db,int $editor,string $id,int $version,string $action,array $input,?array $catalog,?callable $guard=null):void{
 $db->beginTransaction();
 try{
  $r=place_draft($db,$id);if((int)$r['version']!==$version)throw new InvalidArgumentException('Черновик изменился. Обновите страницу.');
  if($r['archived']&&$action!=='place-restore')throw new InvalidArgumentException('Восстановите черновик из архива.');
  if($guard!==null)$guard($r);
  $b=$r['body'];$base=$r['base_sha'];
  if($action==='place-archive'){
   $db->prepare('INSERT INTO place_draft_archive VALUES(?,?,?)')->execute([$id,now_utc(),$editor]);
  }elseif($action==='place-restore'){
   if(!$r['archived'])throw new InvalidArgumentException('Черновик не в архиве.');
   $db->prepare('DELETE FROM place_draft_archive WHERE draft_id=?')->execute([$id]);
  }elseif(in_array($action,['place-link','place-unlink'],true)){
   $mid=field($input,'inbox_id',32);$material=place_material($db,$mid);
   if($action==='place-link'){
    if($material['state']==='rejected')throw new InvalidArgumentException('Материал отклонён.');
    if($material['place_id']!==''&&($r['mode']!=='edit'||$material['place_id']!==$r['place_id']))throw new InvalidArgumentException('Материал относится к другому месту.');
    $db->prepare('INSERT OR IGNORE INTO place_draft_materials VALUES(?,?,?,?)')->execute([$id,$mid,now_utc(),$editor]);
   }else $db->prepare('DELETE FROM place_draft_materials WHERE draft_id=? AND inbox_id=?')->execute([$id,$mid]);
  }else
  if($action==='place-header'){
   $b['note']=field($input,'note',40000);
   if($r['mode']==='new'){
    foreach(['name','category','region','area','locality','address','intro','see','visit','access','lodgingType'] as $k)$b['place'][$k]=field($input,$k, in_array($k,['intro','see','visit'],true)?12000:1000);
   }
  }elseif($action==='place-fact'){
   $key=field($input,'field',60);if(!isset(PLACE_FIELDS[$key]))throw new InvalidArgumentException('Выберите поле.');
   $b['facts'][$key]=['text'=>field($input,'text',12000),'label'=>field($input,'label',1000),'url'=>field($input,'url',3000),'checked'=>field($input,'checked',10),'confirmed'=>($input['confirmed']??'')==='1','phone_number'=>field($input,'phone_number',40),'phone_label'=>field($input,'phone_label',200)];
  }elseif($action==='place-remove'){
   $key=field($input,'field',60);unset($b['facts'][$key]);
  }elseif($action==='place-rebase'){
   $c=place_snapshot($catalog);
   if($r['mode']==='edit'){
    $current=$c['places'][$r['place_id']]??null;
    if(!$current||array_intersect_key($current,$b['identity'])!==$b['identity'])throw new InvalidArgumentException('Идентичность места изменилась. Создайте новый черновик после сверки.');
    $facts=$c['visits']['places'][$r['place_id']]['facts']??[];
    foreach($b['facts'] as $k=>$v)if(($facts[$k]??null)!==($b['previous'][$k]??null))throw new InvalidArgumentException('Опубликованный факт изменился: '.PLACE_FIELDS[$k].'. Требуется новый черновик и сверка.');
    $b['previous']=$facts;
   }elseif(isset($c['places'][$r['place_id']]))throw new InvalidArgumentException('ID уже занят.');
   $base=$c['sha'];
   foreach($b['facts'] as &$fact)$fact['confirmed']=false;unset($fact);
  }else throw new InvalidArgumentException('Неизвестное действие.');
  $now=now_utc();$q=$db->prepare('UPDATE place_drafts SET body=?,base_sha=?,version=version+1,updated_at=?,editor_id=? WHERE id=? AND version=?');
  $q->execute([json_encode($b,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),$base,$now,$editor,$id,$version]);
  if($q->rowCount()!==1)throw new InvalidArgumentException('Конфликт изменения.');
  $db->prepare('INSERT INTO place_draft_audit(draft_id,editor_id,created_at,action,version) VALUES(?,?,?,?,?)')->execute([$id,$editor,$now,$action,$version+1]);$db->commit();
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function place_norm(string $v):string{
 // Russian case folding without requiring mbstring.
 return str_replace('ё','е',strtolower(strtr(trim($v),array_combine(preg_split('//u','АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ',-1,PREG_SPLIT_NO_EMPTY),preg_split('//u','абвгдеёжзийклмнопрстуфхцчшщъыьэюя',-1,PREG_SPLIT_NO_EMPTY)))));
}
function place_patch(array $r,?array $catalog):array{
 if(!empty($r['archived']))throw new InvalidArgumentException('Черновик находится в архиве.');
 $c=place_snapshot($catalog);if($r['base_sha']!==$c['sha'])throw new InvalidArgumentException('Версия каталога изменилась. Сначала сверка черновика.');
 $b=$r['body'];$id=$r['place_id'];$sources=[];$facts=[];$previous=[];
 if(!$b['facts'])throw new InvalidArgumentException('Добавьте хотя бы один подтверждённый факт.');
 foreach($b['facts'] as $k=>$f){
  if(!isset(PLACE_FIELDS[$k])||!$f['confirmed']||$f['text']===''||$f['label']===''||!media_https($f['url'])||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$f['checked'])||!checkdate((int)substr($f['checked'],5,2),(int)substr($f['checked'],8,2),(int)substr($f['checked'],0,4))||$f['checked']>gmdate('Y-m-d'))throw new InvalidArgumentException('Проверьте факт и публичный источник: '.(PLACE_FIELDS[$k]??$k));
  $sid='editor-'.$r['id'].'-'.strtolower($k);$source=['label'=>$f['label'],'url'=>$f['url'],'checked'=>$f['checked']];
  if(isset($c['visits']['sources'][$sid])&&$c['visits']['sources'][$sid]!==$source)throw new InvalidArgumentException('Конфликт источника.');
  $sources[$sid]=$source;$facts[$k]=['text'=>$f['text'],'source'=>$sid];
  $number=$f['phone_number']??'';$label=$f['phone_label']??'';
  if($number!==''||$label!==''){
   if(!preg_match('/^\+[1-9][0-9]{7,14}$/D',$number)||$label==='')throw new InvalidArgumentException('Проверьте публичный телефон: международный номер и подпись.');
   $facts[$k]['phone']=['number'=>$number,'label'=>$label];
  }elseif(isset($b['previous'][$k]['phone']))throw new InvalidArgumentException('У опубликованного факта есть телефон. Сохраните или уточните его; удаление требует отдельного выпуска.');
  if(isset($b['previous'][$k]))$previous[$k]=$b['previous'][$k];
 }
 $entry=['id'=>$id,'facts'=>$facts];$out=['base'=>$c['sha'],'sources'=>$sources,'create'=>[],'update'=>[]];
 if($r['mode']==='edit'){
  if(!isset($c['places'][$id]))throw new InvalidArgumentException('Место отсутствует.');
  foreach($facts as $k=>$f)if(($c['visits']['places'][$id]['facts'][$k]??null)!==($b['previous'][$k]??null))throw new InvalidArgumentException('Факт изменился, требуется сверка.');
  if($previous)$entry['previous_facts']=$previous;$out['update'][]=$entry;
 }else{
  $p=['id'=>$id];foreach(['name','category','region','area','locality','address','intro','see','visit','access'] as $k){$p[$k]=$b['place'][$k]??'';if($k!=='address'&&$p[$k]==='')throw new InvalidArgumentException('Заполните обязательные поля нового места.');}
  if(!isset(PLACE_CATEGORIES[$p['category']],PLACE_ACCESS[$p['access']])||!in_array($p['region'],PLACE_REGIONS,true))throw new InvalidArgumentException('Проверьте категорию, регион и доступ.');
  if(isset($c['places'][$id]))throw new InvalidArgumentException('ID уже занят.');
  foreach($c['places'] as $old)if(place_norm($old['name'])===place_norm($p['name'])&&place_norm($old['locality'])===place_norm($p['locality']))throw new InvalidArgumentException('Возможный дубль места.');
  if($p['category']==='stay'){$p['lodgingType']=$b['place']['lodgingType']??'';if(!isset(PLACE_LODGING[$p['lodgingType']]))throw new InvalidArgumentException('Выберите тип ночлега.');}
  $entry['place']=$p;$out['create'][]=$entry;
 }
 return $out;
}

function place_material(PDO $db,string $id):array{
 if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new InvalidArgumentException('Некорректный материал.');
 $q=$db->prepare('SELECT * FROM inbox WHERE id=?');$q->execute([$id]);$r=$q->fetch();
 if(!$r)throw new InvalidArgumentException('Материал не найден.');return $r;
}
function place_materials(PDO $db,string $draft):array{
 $q=$db->prepare('SELECT i.* FROM inbox i JOIN place_draft_materials m ON m.inbox_id=i.id WHERE m.draft_id=? ORDER BY i.created_at DESC');$q->execute([$draft]);return $q->fetchAll();
}
function place_draft_list(PDO $db,string $search,bool $archived,int $page):array{
 $db->sqliteCreateFunction('editor_norm','place_norm',1);
 $sql='SELECT d.*,a.archived_at,(SELECT COUNT(*) FROM place_draft_materials m WHERE m.draft_id=d.id) material_count FROM place_drafts d LEFT JOIN place_draft_archive a ON a.draft_id=d.id WHERE a.draft_id IS '.($archived?'NOT NULL':'NULL');
 $args=[];
 if($search!==''){$sql.=" AND instr(editor_norm(COALESCE(json_extract(d.body,'$.place.name'),json_extract(d.body,'$.identity.name'),'')||' '||COALESCE(json_extract(d.body,'$.place.locality'),json_extract(d.body,'$.identity.locality'),'')||' '||d.place_id),?)>0";$args[]=place_norm($search);}
 $sql.=' ORDER BY d.updated_at DESC,d.id DESC LIMIT 31 OFFSET '.((max(1,min(1000,$page))-1)*30);
 $q=$db->prepare($sql);$q->execute($args);return $q->fetchAll();
}
