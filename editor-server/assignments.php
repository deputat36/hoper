<?php
declare(strict_types=1);
// Assignment is responsibility, not a new task status or a confidentiality boundary.
function assignment_migrate(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS task_assignments(task_id TEXT PRIMARY KEY REFERENCES editorial_tasks(id),assignee_id INTEGER NOT NULL REFERENCES editors(id),assigned_by INTEGER NOT NULL REFERENCES editors(id),assigned_at TEXT NOT NULL,seen_at TEXT NOT NULL DEFAULT '');
 CREATE INDEX IF NOT EXISTS task_assignee ON task_assignments(assignee_id,seen_at);
 CREATE TABLE IF NOT EXISTS task_assignment_audit(id INTEGER PRIMARY KEY,task_id TEXT NOT NULL REFERENCES editorial_tasks(id),actor_id INTEGER NOT NULL REFERENCES editors(id),previous_id INTEGER REFERENCES editors(id),next_id INTEGER REFERENCES editors(id),created_at TEXT NOT NULL);");
}
function assignment_get(PDO $db,string $id):?array{
 $q=$db->prepare("SELECT a.*,e.login,e.enabled,COALESCE(x.role,'editor') role FROM task_assignments a JOIN editors e ON e.id=a.assignee_id LEFT JOIN editor_access x ON x.editor_id=e.id WHERE a.task_id=?");$q->execute([$id]);return $q->fetch()?:null;
}
function assignment_people(PDO $db):array{
 return $db->query("SELECT e.id,e.login FROM editors e LEFT JOIN editor_access a ON a.editor_id=e.id WHERE e.enabled=1 AND COALESCE(a.role,'editor')='editor' ORDER BY e.login")->fetchAll();
}
function assignment_set(PDO $db,array $user,string $id,int $version,int $assignee):void{
 if(!staff_manager($user))throw new InvalidArgumentException('Назначать исполнителей может руководитель.');
 $db->exec('BEGIN IMMEDIATE');
 try{
  $actor=staff_row($db,(int)$user['id']);
  if(!$actor['enabled']||!staff_manager($actor)||!hash_equals(account_stamp($actor),$_SESSION['credential_stamp']??''))throw new InvalidArgumentException('Полномочия изменились.');
  $r=task_get($db,$id);
  if((int)$r['version']!==$version)throw new InvalidArgumentException('Задание изменилось. Обновите страницу.');
  if($assignee<0)throw new InvalidArgumentException('Некорректный исполнитель.');
  if($assignee){$target=staff_row($db,$assignee);if(!$target['enabled']||$target['role']!=='editor')throw new InvalidArgumentException('Выберите действующего редактора.');}
  $old=assignment_get($db,$id);$previous=(int)($old['assignee_id']??0);
  if($previous===$assignee){$db->exec('COMMIT');return;}
  $now=now_utc();
  if($assignee)$db->prepare("INSERT INTO task_assignments(task_id,assignee_id,assigned_by,assigned_at,seen_at) VALUES(?,?,?,?,'') ON CONFLICT(task_id) DO UPDATE SET assignee_id=excluded.assignee_id,assigned_by=excluded.assigned_by,assigned_at=excluded.assigned_at,seen_at=''")->execute([$id,$assignee,$user['id'],$now]);
  else $db->prepare('DELETE FROM task_assignments WHERE task_id=?')->execute([$id]);
  $db->prepare('UPDATE editorial_tasks SET version=version+1,updated_at=?,editor_id=? WHERE id=? AND version=?')->execute([$now,$user['id'],$id,$version]);
  $db->prepare('INSERT INTO task_assignment_audit(task_id,actor_id,previous_id,next_id,created_at) VALUES(?,?,?,?,?)')->execute([$id,$user['id'],$previous?:null,$assignee?:null,$now]);
  task_audit($db,$id,(int)$user['id'],'assignment',$r,task_get($db,$id));
  $db->exec('COMMIT');
 }catch(Throwable $e){$db->exec('ROLLBACK');throw $e;}
}
function assignment_ack(PDO $db,int $editor,string $id,int $version):void{
 $db->exec('BEGIN IMMEDIATE');
 try{
  $task=task_get($db,$id);$r=assignment_get($db,$id);
  if((int)$task['version']!==$version||!$r||(int)$r['assignee_id']!==$editor||!$r['enabled']||$r['role']!=='editor')throw new InvalidArgumentException('Назначение изменилось или относится к другому сотруднику.');
  $db->prepare("UPDATE task_assignments SET seen_at=? WHERE task_id=? AND assignee_id=? AND seen_at=''")->execute([now_utc(),$id,$editor]);
  $db->exec('COMMIT');
 }catch(Throwable $e){$db->exec('ROLLBACK');throw $e;}
}
function assignment_summary(PDO $db,int $editor,string $today):array{
 $q=$db->prepare("SELECT COUNT(*) assigned,COALESCE(SUM(CASE WHEN a.seen_at='' THEN 1 ELSE 0 END),0) unread,COALESCE(SUM(CASE WHEN t.due<>'' AND t.due<=? AND (t.state NOT IN ('done','not-applicable') OR t.due>t.checked) THEN 1 ELSE 0 END),0) due,COALESCE(SUM(CASE WHEN t.state='waiting' THEN 1 ELSE 0 END),0) waiting FROM task_assignments a JOIN editorial_tasks t ON t.id=a.task_id WHERE a.assignee_id=?");$q->execute([$today,$editor]);return $q->fetch();
}
function assignment_load(PDO $db,string $today):array{
 $q=$db->prepare("SELECT e.login,e.enabled,COALESCE(x.role,'editor') role,COUNT(*) total,SUM(CASE WHEN t.state NOT IN ('done','not-applicable') THEN 1 ELSE 0 END) active,SUM(CASE WHEN t.due<>'' AND t.due<=? AND (t.state NOT IN ('done','not-applicable') OR t.due>t.checked) THEN 1 ELSE 0 END) due FROM task_assignments a JOIN editorial_tasks t ON t.id=a.task_id JOIN editors e ON e.id=a.assignee_id LEFT JOIN editor_access x ON x.editor_id=e.id GROUP BY e.id ORDER BY active DESC,e.login");$q->execute([$today]);return $q->fetchAll();
}
