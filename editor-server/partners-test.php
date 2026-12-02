<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/place-editor.php';require __DIR__.'/quality.php';require __DIR__.'/tasks.php';require __DIR__.'/partners.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);migrate($db);task_migrate($db);partner_migrate($db);partner_migrate($db);
$db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester','fixture']);
$c=catalog_parse('export default {"places":[{"id":"museum","name":"Музей ремёсел","locality":"Борисоглебск"}]};',str_repeat('a',40));
$c['providers']=['organizations'=>[['id'=>'org-museum','placeId'=>'museum']]];$c['video']=['contributors'=>['author'=>['name'=>'Автор']]];
$id=partner_new($db,1,['name'=>'Музей ремёсел','type'=>'museum','locality'=>'Борисоглебск']);
rejects(fn()=>partner_new($db,1,['name'=>'МУЗЕЙ РЕМЕСЕЛ','type'=>'museum','locality'=>'БОРИСОГЛЕБСК']),'Duplicate');
$f=['name'=>'Музей ремёсел','type'=>'museum','locality'=>'Борисоглебск','state'=>'discussion','contact_name'=>'Контакт','contact_details'=>'PRIVATE-FIXTURE','contact_basis'=>'Данные предоставлены для связи','purpose'=>'Фотоархив','public_url'=>'https://example.org'];
rejects(fn()=>partner_save($db,1,$id,1,$c,'partner-save',array_replace($f,['contact_basis'=>''])),'Missing contact basis');
partner_save($db,1,$id,1,$c,'partner-save',$f);
check(!str_contains(json_encode(partner_list($db,'','','')), 'PRIVATE-FIXTURE'),'List excludes private contact');
rejects(fn()=>partner_save($db,1,$id,1,$c,'partner-save',$f),'Stale edit');
partner_save($db,1,$id,2,$c,'partner-interaction',['channel'=>'meeting','occurred'=>'2026-01-01','summary'=>'Обсуждение сотрудничества']);
rejects(fn()=>partner_save($db,1,$id,3,$c,'partner-link',['link_kind'=>'author','entity_id'=>'fake']),'Unknown entity');
partner_save($db,1,$id,3,$c,'partner-link',['link_kind'=>'organization','entity_id'=>'org-museum']);
partner_save($db,1,$id,4,$c,'partner-link',['link_kind'=>'organization','entity_id'=>'org-museum']);
check((int)$db->query('SELECT count(*) FROM partner_links')->fetchColumn()===1,'Duplicate link');
$tid=partner_task_new($db,1,$id,5,$c,['title'=>'Получить архивное фото','place_id'=>'museum','due'=>'2027-01-15']);
check(task_get($db,$tid)['place_id']==='museum'&&(int)$db->query('SELECT count(*) FROM partner_tasks')->fetchColumn()===1,'Atomic task link');
rejects(fn()=>partner_task_new($db,1,$id,5,$c,['title'=>'Дубль']),'Stale task creation');
check((int)$db->query('SELECT count(*) FROM editorial_tasks')->fetchColumn()===1,'No orphan task');
partner_save($db,1,$id,6,$c,'partner-task-unlink',['task_id'=>$tid]);
check(task_get($db,$tid)['id']===$tid&&(int)$db->query('SELECT count(*) FROM partner_tasks')->fetchColumn()===0,'Unlink does not delete task');
check((int)$db->query('SELECT count(*) FROM partner_audit')->fetchColumn()===7,'Audit history');
echo "editor-partners: OK\n";
