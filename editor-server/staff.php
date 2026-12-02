<?php
declare(strict_types=1);
// Management capability is separate from editorial role and can only be granted by CLI.
function staff_row(PDO $db,int $id):array{
 $q=$db->prepare("SELECT e.id,e.login,e.enabled,e.password_hash,COALESCE(a.role,'editor') role,COALESCE(a.nonce,'') nonce,CASE WHEN m.editor_id IS NOT NULL AND COALESCE(a.role,'editor')='editor' THEN 1 ELSE 0 END manager FROM editors e LEFT JOIN editor_access a ON a.editor_id=e.id LEFT JOIN editor_managers m ON m.editor_id=e.id WHERE e.id=?");
 $q->execute([$id]);$r=$q->fetch();if(!$r)throw new InvalidArgumentException('Учётная запись не найдена.');return $r;
}
function staff_version(array $r):string{return hash('sha256','staff-version:'.account_stamp($r).':'.$r['enabled']);}
function staff_list(PDO $db):array{
 $rows=[];foreach($db->query('SELECT id FROM editors ORDER BY login')->fetchAll() as $id){$r=staff_row($db,(int)$id['id']);$r['version']=staff_version($r);unset($r['password_hash'],$r['nonce']);$rows[]=$r;}return $rows;
}
function staff_manager(?array $user):bool{return $user&&$user['role']==='editor'&&!empty($user['manager']);}
function staff_password(array $input,string $key='password'):string{
 $p=$input[$key]??null;
 if(!is_string($p)||strlen($p)<14||strlen($p)>72||str_contains($p,"\0"))throw new InvalidArgumentException('Пароль должен содержать от 14 до 72 байт.');
 return $p;
}
function staff_mutate(PDO $db,array $user,string $action,array $input,string $ip):void{
 if(!staff_manager($user))throw new InvalidArgumentException('Недостаточно прав.');
 $password=$input['current_password']??null;
 if(!is_string($password)||strlen($password)>1024||str_contains($password,"\0"))throw new InvalidArgumentException('Подтвердите текущий пароль руководителя.');
 // Existing login throttling also applies to privileged password confirmations.
 $stamp=null;$verified=login_attempt($db,$user['login'],$password,$ip,$stamp);
 if($verified!==(int)$user['id'])throw new InvalidArgumentException('Не удалось подтвердить текущий пароль. Проверьте его или повторите позже.');
 $db->exec('BEGIN IMMEDIATE');
 try{
  $actor=staff_row($db,(int)$user['id']);
  if(!$actor['enabled']||!staff_manager($actor)||!hash_equals(account_stamp($actor),$stamp??'')||!hash_equals(account_stamp($actor),$_SESSION['credential_stamp']??''))throw new InvalidArgumentException('Сессия или полномочия изменились. Войдите заново.');
  if($action==='staff-create'){
   $login=field($input,'login',64);$role=field($input,'role',20);
   if(!preg_match('/^[a-zA-Z0-9._-]{3,64}$/D',$login)||!in_array($role,['editor','intake'],true))throw new InvalidArgumentException('Проверьте логин и роль.');
   $q=$db->prepare('SELECT 1 FROM editors WHERE lower(login)=lower(?)');$q->execute([$login]);if($q->fetchColumn())throw new InvalidArgumentException('Логин уже занят.');
   $hash=password_hash(staff_password($input),PASSWORD_DEFAULT);
   $db->prepare('INSERT INTO editors(login,password_hash,enabled) VALUES(?,?,1)')->execute([$login,$hash]);$target=(int)$db->lastInsertId();
   $db->prepare('INSERT INTO editor_access(editor_id,role,nonce) VALUES(?,?,?)')->execute([$target,$role,ident()]);
  }else{
   $target=filter_var($input['target']??null,FILTER_VALIDATE_INT);
   if(!$target||$target<1||$target===(int)$user['id'])throw new InvalidArgumentException('Собственная учётная запись изменяется через оператора сервера.');
   $r=staff_row($db,$target);
   if($r['manager'])throw new InvalidArgumentException('Руководителей изменяет только оператор сервера.');
   if(!hash_equals(staff_version($r),field($input,'version',64)))throw new InvalidArgumentException('Учётная запись изменилась. Обновите страницу.');
   $role=$r['role'];$enabled=(int)$r['enabled'];
   switch($action){
    case 'staff-role':$role=field($input,'role',20);if(!in_array($role,['editor','intake'],true))throw new InvalidArgumentException('Неизвестная роль.');break;
    case 'staff-disable':$enabled=0;break;
    case 'staff-enable':$enabled=1;break;
    case 'staff-revoke':break;
    case 'staff-reset':
     $db->prepare('UPDATE editors SET password_hash=? WHERE id=?')->execute([password_hash(staff_password($input),PASSWORD_DEFAULT),$target]);break;
    default:throw new InvalidArgumentException('Неизвестное действие.');
   }
   $db->prepare('UPDATE editors SET enabled=? WHERE id=?')->execute([$enabled,$target]);
   $db->prepare('INSERT INTO editor_access(editor_id,role,nonce) VALUES(?,?,?) ON CONFLICT(editor_id) DO UPDATE SET role=excluded.role,nonce=excluded.nonce')->execute([$target,$role,ident()]);
  }
  $db->prepare('INSERT INTO account_audit(actor_id,target_id,action,created_at) VALUES(?,?,?,?)')->execute([(int)$user['id'],$target,$action,now_utc()]);
  $db->exec('COMMIT');
 }catch(Throwable $e){$db->exec('ROLLBACK');throw $e;}
}
