<?php
declare(strict_types=1);
// Only a trusted shell operator manages accounts. Never expose this file to HTTP.
require __DIR__.'/lib.php';
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
umask(0077);
try{
 $dir=private_dir();if(!is_file($dir.'/editor.sqlite'))throw new RuntimeException('Run setup first.');
 $db=db($dir);account_migrate($db);
 $cmd=$argv[1]??'';$login=$argv[2]??'';
 if($cmd==='list'&&count($argv)===2){
  echo json_encode($db->query("SELECT e.login,e.enabled,COALESCE(a.role,'editor') role FROM editors e LEFT JOIN editor_access a ON a.editor_id=e.id ORDER BY e.login")->fetchAll(),JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR).PHP_EOL;exit;
 }
 if(!preg_match('/^[a-zA-Z0-9._-]{3,64}$/D',$login)||!in_array($cmd,['role','disable','enable','revoke','grant-manager','revoke-manager'],true)||count($argv)!==($cmd==='role'?4:3))throw new InvalidArgumentException('Usage: accounts.php list | role LOGIN editor|intake | disable LOGIN | enable LOGIN | revoke LOGIN | grant-manager LOGIN | revoke-manager LOGIN');
 $db->exec('BEGIN IMMEDIATE');
 try{
  $q=$db->prepare("SELECT e.id,e.enabled,COALESCE(a.role,'editor') role FROM editors e LEFT JOIN editor_access a ON a.editor_id=e.id WHERE e.login=?");$q->execute([$login]);$u=$q->fetch();
  if(!$u)throw new InvalidArgumentException('Account not found.');
  $role=$cmd==='role'?$argv[3]:$u['role'];$enabled=$cmd==='disable'?0:($cmd==='enable'?1:(int)$u['enabled']);
  if(!in_array($role,['editor','intake'],true))throw new InvalidArgumentException('Invalid role.');
  if($cmd==='grant-manager'){
   if($role!=='editor'||!$enabled)throw new InvalidArgumentException('Manager must be an enabled editor.');
   $db->prepare('INSERT OR IGNORE INTO editor_managers(editor_id) VALUES(?)')->execute([$u['id']]);
  }
  if($cmd==='revoke-manager'||$role==='intake')$db->prepare('DELETE FROM editor_managers WHERE editor_id=?')->execute([$u['id']]);
  $db->prepare('UPDATE editors SET enabled=? WHERE id=?')->execute([$enabled,$u['id']]);
  $db->prepare('INSERT INTO editor_access(editor_id,role,nonce) VALUES(?,?,?) ON CONFLICT(editor_id) DO UPDATE SET role=excluded.role,nonce=excluded.nonce')->execute([$u['id'],$role,ident()]);
  if(!(int)$db->query("SELECT COUNT(*) FROM editors e LEFT JOIN editor_access a ON a.editor_id=e.id WHERE e.enabled=1 AND COALESCE(a.role,'editor')='editor'")->fetchColumn())throw new InvalidArgumentException('Keep at least one enabled trusted editor.');
  $db->prepare('INSERT INTO account_audit(actor_id,target_id,action,created_at) VALUES(NULL,?,?,?)')->execute([$u['id'],'cli-'.$cmd,now_utc()]);
  $db->exec('COMMIT');
 }catch(Throwable $e){$db->exec('ROLLBACK');throw $e;}
 echo "Account updated; previous sessions revoked.\n";
}catch(Throwable $e){fwrite(STDERR,$e->getMessage().PHP_EOL);exit(1);}
