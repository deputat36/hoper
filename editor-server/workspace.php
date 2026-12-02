<?php
declare(strict_types=1);
// A read-only queue spanning existing draft tables. No duplicate workflow states.
const WORK_KINDS=['place'=>'Места','provider'=>'Организации и услуги','plan'=>'Маршруты и афиша','heritage'=>'История и статьи','video'=>'Авторы и видео','comparison'=>'Тогда и сейчас','release'=>'Выпуски фото'];
function work_rows(PDO $db,?array $catalog,string $kind='',string $state='',string $search='',int $page=1):array{
 $queries=[
  'place'=>"SELECT d.id,d.place_id,d.base_sha,d.updated_at,d.body,'place' kind,d.mode subtype,CASE WHEN a.draft_id IS NULL THEN 'active' ELSE 'archived' END state,'' photo_id FROM place_drafts d LEFT JOIN place_draft_archive a ON a.draft_id=d.id",
  'provider'=>"SELECT id,'' place_id,base_sha,updated_at,body,'provider' kind,kind subtype,'active' state,'' photo_id FROM provider_drafts",
  'plan'=>"SELECT id,'' place_id,base_sha,updated_at,body,'plan' kind,kind subtype,'active' state,'' photo_id FROM plan_drafts",
  'heritage'=>"SELECT id,'' place_id,base_sha,updated_at,body,'heritage' kind,kind subtype,'active' state,'' photo_id FROM heritage_drafts",
  'video'=>"SELECT id,'' place_id,base_sha,updated_at,body,'video' kind,kind subtype,'active' state,'' photo_id FROM video_drafts",
  'comparison'=>"SELECT id,place_id,base_sha,updated_at,body,'comparison' kind,'' subtype,'active' state,'' photo_id FROM comparison_drafts",
  'release'=>"SELECT r.id,i.place_id,r.base_sha,r.updated_at,json_object('title',COALESCE(NULLIF(m.title,''),p.filename)) body,'release' kind,'' subtype,r.status state,p.id photo_id FROM release_jobs r JOIN photos p ON p.id=r.photo_id JOIN inbox i ON i.id=r.inbox_id LEFT JOIN photo_editorial m ON m.photo_id=p.id"
 ];
 if($kind!==''&&!isset($queries[$kind]))throw new InvalidArgumentException('Неизвестный тип задачи.');
 $parts=$kind===''?array_values($queries):[$queries[$kind]];
 $rows=[];$counts=['active'=>0,'stale'=>0,'archived'=>0,'release'=>0];$q=place_norm($search);
 foreach($db->query(implode(' UNION ALL ',$parts).' ORDER BY updated_at DESC,id DESC') as $r){
  $b=json_decode($r['body'],true,512,JSON_THROW_ON_ERROR);
  $v=$b['record']??[];
  $title=match($r['kind']){
   'place'=>$b['place']['name']??$b['identity']['name']??'',
   'provider'=>$v['name']??$catalog['places'][$v['placeId']??'']['name']??'',
   'plan'=>$v['event']['title']??$v['name']??'',
   'heritage'=>$v['name']??$v['title']??'',
   'video'=>$v['name']??$v['title']??'',
   default=>$b['title']??'',
  };
  $title=$title?:($catalog['places'][$r['place_id']]['name']??'')?:'Новый черновик';
  $group=$r['kind']==='release'?'release':($r['state']==='archived'?'archived':(($catalog&&$r['base_sha']!==$catalog['sha'])?'stale':'active'));
  $counts[$group]++;
  if($state!==''&&$state!==$group)continue;
  if($q!==''&&!str_contains(place_norm($title.' '.$r['place_id'].' '.WORK_KINDS[$r['kind']]),$q))continue;
  $href=match($r['kind']){
   'place'=>'?places=1&draft='.$r['id'],
   'provider'=>'?providers=1&draft='.$r['id'],
   'plan'=>'?plans=1&draft='.$r['id'],
   'heritage'=>'?heritage=1&draft='.$r['id'],
   'video'=>'?videos=1&draft='.$r['id'],
   'comparison'=>'?compare=1&draft='.$r['id'],
   'release'=>'?media='.$r['photo_id'],
  };
  $rows[]=['id'=>$r['id'],'kind'=>$r['kind'],'title'=>$title,'group'=>$group,'label'=>$r['kind']==='release'?(RELEASE_STATES[$r['state']]??$r['state']):match($group){'stale'=>'Нужна сверка каталога','archived'=>'В архиве',default=>'Черновик'},'updated'=>$r['updated_at'],'href'=>$href];
 }
 return ['counts'=>$counts,'total'=>count($rows),'rows'=>array_slice($rows,(max(1,$page)-1)*25,25)];
}
function work_nav(string $active=''):void{
 $links=['home'=>['./','Приём'],'inbox'=>['?inbox=1#inbox','Входящие'],'work'=>['?work=1','Черновики'],'quality'=>['?quality=1','Качество'],'tasks'=>['?tasks=1','Задания'],'partners'=>['?partners=1','Партнёры'],'publish'=>['?publish=1','Публикации']];
 echo '<nav class="work-nav" aria-label="Разделы редакции">';
 foreach($links as $key=>[$href,$label])echo '<a href="'.h($href).'"'.($active===$key?' aria-current="page"':'').'>'.h($label).'</a>';
 echo '</nav>';
}
