<?php
declare(strict_types=1);
// Read-only readiness based on the same validators used by the individual editors.
const PUBLISH_TABLES=['place'=>'place_drafts','provider'=>'provider_drafts','plan'=>'plan_drafts','heritage'=>'heritage_drafts','video'=>'video_drafts','comparison'=>'comparison_drafts'];
const PUBLISH_SECTIONS=['place'=>'places','provider'=>'providers','plan'=>'plans','heritage'=>'heritage','video'=>'videos','comparison'=>'compare'];
function publish_draft(PDO $db,string $kind,string $id):array{
 return match($kind){
  'place'=>place_draft($db,$id),'provider'=>provider_get($db,$id),'plan'=>plan_get($db,$id),
  'heritage'=>heritage_get($db,$id),'video'=>video_get($db,$id),'comparison'=>comparison_get($db,$id),
  default=>throw new InvalidArgumentException('Неизвестный редактор.')
 };
}
function publish_patch(PDO $db,string $kind,array $draft,?array $catalog):array{
 return match($kind){
  'place'=>place_patch($draft,$catalog),'provider'=>provider_patch($draft,$catalog),'plan'=>plan_patch($draft,$catalog),
  'heritage'=>heritage_patch($draft,$catalog),'video'=>video_patch($draft,$catalog),'comparison'=>comparison_patch($db,$draft,$catalog),
  default=>throw new InvalidArgumentException('Неизвестный редактор.')
 };
}
function publish_draft_status(PDO $db,string $kind,string $id,?array $catalog):array{
 $d=publish_draft($db,$kind,$id);$b=$d['body'];$r=$b['record']??[];
 $pid=$d['place_id']??$r['placeId']??'';
 $title=($b['place']['name']??$b['identity']['name']??$r['event']['title']??$r['name']??$r['title']??$b['title']??'')?:($catalog['places'][$pid]['name']??'')?:($d['entity_id']??$id);
 $row=['id'=>$id,'kind'=>$kind,'title'=>$title,'version'=>(int)$d['version'],'updated'=>$d['updated_at'],'href'=>'?'.PUBLISH_SECTIONS[$kind].'=1&draft='.$id,'state'=>'blocked','reason'=>'','manual'=>false];
 if(!empty($d['archived'])){$row['state']='archived';$row['reason']='В архиве';return $row;}
 if(!$catalog||$d['base_sha']!==$catalog['sha']){$row['state']='stale';$row['reason']='Требуется сверка каталога';return $row;}
 try{
  $patch=publish_patch($db,$kind,$d,$catalog);
  $row['state']='ready';$row['manual']=in_array($patch['schema']??'',['prikhoperye-route-review-v1','prikhoperye-comparison-review-v1'],true);
  $row['reason']=$row['manual']?'Готово предложение для ручной проверки':'Можно сформировать пакет проверки';
 }catch(InvalidArgumentException $e){$row['reason']=$e->getMessage();}
 return $row;
}
function publish_photo_status(PDO $db,string $dir,string $id,?array $catalog,string $updated):array{
 $p=media_photo($db,$id);$m=media_get($db,$id);$d=media_derivative($db,$id);$links=photo_links($db,$id);$job=release_latest($db,$id);
 $row=['id'=>$id,'kind'=>'photo','title'=>$m['title']?:$p['filename'],'updated'=>$updated,'href'=>'?media='.$id,'state'=>'blocked','reason'=>'','manual'=>false];
 if($job&&in_array($job['status'],['queued','checking','review','approved','submitting','draft','merged','live','attention'],true)){
  $row['state']=$job['status']==='live'?'live':'release';$row['reason']=RELEASE_STATES[$job['status']];return $row;
 }
 if(!$catalog||$links['catalog_sha']!==$catalog['sha']){$row['state']='stale';$row['reason']='Проверьте связи с текущим каталогом';return $row;}
 if(release_locked($db,$p['inbox_id'])){$row['reason']='Другой снимок этого материала участвует в выпуске';return $row;}
 $p['place_id']=$links['places'][0]??'';$missing=media_ready($p,$m,$d);
 foreach($links['places'] as $pid)if(!isset($catalog['places'][$pid]))$missing[]='Место отсутствует в каталоге';
 if(!$links['places'])$missing[]='Нет подтверждённых связей';
 if($d&&(!media_file($db,$dir,$id,false)||!media_file($db,$dir,$id,true)))$missing[]='Нет файла WebP';
 if($missing){$row['reason']=implode('; ',array_unique($missing));return $row;}
 $row['state']='ready';$row['reason']='Проверьте публичные сведения в карточке снимка';return $row;
}
function publish_rows(PDO $db,string $dir,?array $catalog,string $kind,string $state,int $page=1):array{
 // Bounded work: one page is computed from a maximum of 200 latest records per selected type.
 $rows=[];$truncated=false;
 foreach(PUBLISH_TABLES as $k=>$table){
  if($kind!==''&&$kind!==$k)continue;
  $q=$db->query("SELECT id FROM ".$table." ORDER BY updated_at DESC,id DESC LIMIT 201")->fetchAll();
  if(count($q)>200)$truncated=true;
  foreach(array_slice($q,0,200) as $r)$rows[]=publish_draft_status($db,$k,$r['id'],$catalog);
 }
 if($kind===''||$kind==='photo'){
  $q=$db->query("SELECT p.id,COALESCE(m.updated_at,i.updated_at) updated FROM photos p JOIN inbox i ON i.id=p.inbox_id LEFT JOIN photo_editorial m ON m.photo_id=p.id WHERE i.state<>'rejected' ORDER BY updated DESC,p.id DESC LIMIT 201")->fetchAll();
  if(count($q)>200)$truncated=true;
  foreach(array_slice($q,0,200) as $r)$rows[]=publish_photo_status($db,$dir,$r['id'],$catalog,$r['updated']);
 }
 $counts=array_fill_keys(['ready','blocked','stale','release','live','archived'],0);foreach($rows as $r)$counts[$r['state']]++;
 $rows=array_values(array_filter($rows,fn($r)=>$state===''||$r['state']===$state));
 usort($rows,fn($a,$b)=>strcmp($b['updated'],$a['updated'])?:strcmp($a['id'],$b['id']));
 return ['counts'=>$counts,'total'=>count($rows),'rows'=>array_slice($rows,(max(1,$page)-1)*25,25),'truncated'=>$truncated];
}
