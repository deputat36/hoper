<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/place-editor.php';require __DIR__.'/quality.php';require __DIR__.'/tasks.php';require __DIR__.'/staff.php';require __DIR__.'/assignments.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);migrate($db);task_migrate($db);assignment_migrate($db);assignment_migrate($db);
foreach(['manager','editor','collector','disabled'] as $login)$db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute([$login,'fixture']);
$db->exec("INSERT INTO editor_managers(editor_id) VALUES(1); INSERT INTO editor_access(editor_id,role,nonce) VALUES(3,'intake','a'); UPDATE editors SET enabled=0 WHERE id=4;");
$user=staff_row($db,1);$_SESSION=['credential_stamp'=>account_stamp($user)];
$id=task_new($db,1,null,['kind'=>'manual','title'=>'Проверить музей']);
check(count(assignment_people($db))===2,'Only enabled editors selectable');
rejects(fn()=>assignment_set($db,staff_row($db,2),$id,1,2),'Ordinary editor assigned task');
rejects(fn()=>assignment_set($db,$user,$id,1,3),'Collector assigned');
rejects(fn()=>assignment_set($db,$user,$id,1,4),'Disabled editor assigned');
assignment_set($db,$user,$id,1,2);
check((int)task_get($db,$id)['version']===2,'Assignment increments version');
check((int)assignment_summary($db,2,'2026-12-02')['unread']===1,'Unread assignment');
check(task_list($db,null,'','','2026-12-02',1,'mine',2)['total']===1,'Mine filter');
check(task_list($db,null,'','','2026-12-02',1,'unread',1)['total']===0,'No cross-user notification');
rejects(fn()=>assignment_ack($db,1,$id,2),'Other person acknowledged');
assignment_ack($db,2,$id,2);
check((int)assignment_summary($db,2,'2026-12-02')['unread']===0,'Acknowledged');
rejects(fn()=>assignment_set($db,$user,$id,1,1),'Stale assignment accepted');
task_save($db,2,$id,2,['state'=>'waiting','priority'=>'normal','due'=>'2026-12-01','result'=>'Запрошено','checked'=>'','source_url'=>'']);
$s=assignment_summary($db,2,'2026-12-02');check((int)$s['waiting']===1&&(int)$s['due']===1,'Due and waiting counters');
check((int)assignment_load($db,'2026-12-02')[0]['active']===1,'Workload');
$db->exec('UPDATE editors SET enabled=0 WHERE id=2');
check(task_list($db,null,'','','2026-12-02',1,'unavailable',1)['total']===1,'Unavailable assignee filter');
assignment_set($db,$user,$id,3,1);
check((int)assignment_summary($db,2,'2026-12-02')['assigned']===0&&(int)assignment_summary($db,1,'2026-12-02')['unread']===1,'Reassignment resets acknowledgement');
assignment_set($db,$user,$id,4,0);
check(assignment_get($db,$id)===null&&task_list($db,null,'','','2026-12-02',1,'unassigned',1)['total']===1,'Unassign preserves task');
check((int)$db->query('SELECT COUNT(*) FROM task_assignment_audit')->fetchColumn()===3,'Assignment history');
echo "editor-assignments: OK\n";
