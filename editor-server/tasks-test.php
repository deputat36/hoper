<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/place-editor.php';require __DIR__.'/quality.php';require __DIR__.'/tasks.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);migrate($db);task_migrate($db);task_migrate($db);
$db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester','fixture']);
$c=catalog_parse('export default {"places":[{"id":"museum","name":"Музей ремёсел","locality":"Борисоглебск","category":"museums","region":"Воронежская область","access":"verify"}]};',str_repeat('a',40));
$c['profiles']=['museum'=>'museum'];$c['visits']=['places'=>[],'sources'=>[]];
$input=['place_id'=>'museum','kind'=>'map','issue_key'=>'map','catalog_sha'=>$c['sha'],'title'=>'UNTRUSTED'];
$id=task_new($db,1,$c,$input);
check(task_new($db,1,$c,$input)===$id&&task_get($db,$id)['title']!=='UNTRUSTED','Deduplicate exact server-side issue');
rejects(fn()=>task_new($db,1,$c,array_replace($input,['issue_key'=>'fake'])),'Forged issue accepted');
rejects(fn()=>task_new($db,1,$c,array_replace($input,['catalog_sha'=>str_repeat('b',40)])),'Stale issue accepted');
$manual=task_new($db,1,$c,['kind'=>'manual','title'=>'Связаться с музеем','place_id'=>'museum']);
$f=['state'=>'waiting','priority'=>'high','due'=>'2026-12-01','result'=>'Запрошены сведения','source_url'=>'','checked'=>''];
rejects(fn()=>task_save($db,1,$manual,1,array_replace($f,['due'=>''])),'Waiting without follow-up date');
task_save($db,1,$manual,1,$f);
check(task_list($db,$c,'due','РЕМЕСЕЛ','2026-12-02')['total']===1,'Due tasks and normalized search');
rejects(fn()=>task_save($db,1,$manual,1,$f),'Stale update');
rejects(fn()=>task_save($db,1,$manual,2,array_replace($f,['state'=>'done'])),'Done without date');
rejects(fn()=>task_save($db,1,$manual,2,array_replace($f,['source_url'=>'javascript:alert(1)'])),'Unsafe URL');
$done=['state'=>'done','priority'=>'normal','due'=>'2027-01-15','result'=>'Ответ не получен; повторить запрос','checked'=>'2026-12-01','source_url'=>''];
task_save($db,1,$manual,2,$done);
check(task_list($db,$c,'due','','2026-12-02')['total']===0&&task_list($db,$c,'due','','2027-01-15')['total']===1,'Next check date retained after completion');
task_save($db,1,$id,1,array_replace($done,['state'=>'not-applicable','due'=>'','result'=>'Нужно согласовать доступ']));
check(task_index($db)['museum']['map']['map']['state']==='not-applicable','Research status attached to issue');
check(count(quality_rows($c,'2026-12-02'))===1,'Research status does not suppress public quality problem');
check((int)$db->query('SELECT COUNT(*) FROM editorial_task_audit')->fetchColumn()===5,'Audit of changes and creation');
echo "editor-tasks: OK\n";
