<?php
declare(strict_types=1);
require __DIR__.'/lib.php';
function check(bool $ok,string $label): void {if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void {try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$dir=sys_get_temp_dir().'/editor-test-'.ident();mkdir($dir,0700);putenv('PRIKHOPERYE_EDITOR_DATA='.$dir);
try{
 check(private_dir()===$dir,'Private storage resolution');$db=db($dir);migrate($db);migrate($db);
 $db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester',password_hash('test-password-123456',PASSWORD_DEFAULT)]);
 check(login_attempt($db,'tester','incorrect','127.0.0.1')===null,'Bad password');
 $stamp=null;check(login_attempt($db,'tester','test-password-123456','127.0.0.1',$stamp)===1,'Valid login');
 $_SESSION=['editor_id'=>1,'credential_stamp'=>$stamp,'login_at'=>time(),'last'=>time()];
 check(actor($db)['id']===1&&!isset(actor($db)['password_hash']),'Authenticated session excludes hash');
 $db->prepare('UPDATE editors SET password_hash=? WHERE id=1')->execute([password_hash('test-password-123456',PASSWORD_DEFAULT)]);
 check(actor($db)===null,'Credential reset revokes session');$_SESSION=[];
 for($i=0;$i<8;$i++)check(login_attempt($db,'tester','incorrect','127.0.0.2')===null,'Bad password');
 check(login_attempt($db,'tester','test-password-123456','127.0.0.2')===null,'Rate limit');
 $data=['place_id'=>'bsk-museum','place_name'=>'Музей','note'=>'Прислали сведения','author'=>'Автор','rights'=>'unknown'];
 $id=add_inbox($db,$dir,1,$data,[]);check(strlen($id)===32,'Record ID');
 $q=$db->prepare('SELECT * FROM inbox WHERE id=?');$q->execute([$id]);check($q->fetch()['state']==='new','New intake');
 change_state($db,1,$id,1,'accepted','Checked');
 rejects(fn()=>change_state($db,1,$id,1,'rejected',''),'Stale update accepted');
 rejects(fn()=>change_state($db,1,$id,2,'published',''),'False publication allowed');
 check((int)$db->query('SELECT COUNT(*) FROM audit')->fetchColumn()===2,'Audit trail');
 rejects(fn()=>add_inbox($db,$dir,1,['rights'=>'unknown'],[]),'Empty intake accepted');
 rejects(fn()=>add_inbox($db,$dir,1,array_replace($data,['place_id'=>'../escape']),[]),'Invalid ID accepted');
 file_put_contents($dir.'/test.png',base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jNukAAAAASUVORK5CYII='));
 $p=photo_meta($dir.'/test.png');check($p['mime']==='image/png'&&$p['width']===1,'PNG metadata');
 file_put_contents($dir.'/fake.png','<?php echo 1;');rejects(fn()=>photo_meta($dir.'/fake.png'),'Invalid file accepted');
 check(h('<script>')==='&lt;script&gt;','HTML escaping');
 $token=ident();
 $receipt=add_inbox($db,$dir,1,$data,[],$token);
 check(add_inbox($db,$dir,1,$data,[],$token)===$receipt,'Same account and payload reuse receipt');
 rejects(fn()=>add_inbox($db,$dir,1,array_replace($data,['note'=>'Different']),[],$token),'Changed retry accepted');
 $db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester2','fixture']);
 $other=add_inbox($db,$dir,2,$data,[],$token);
 check($other!==$receipt,'Receipt token scoped to account');
 $new=add_inbox($db,$dir,1,$data,[],ident());
 check($new!==$receipt,'Intentional new submission allowed');
 check((int)$db->query('SELECT COUNT(*) FROM intake_receipts')->fetchColumn()===3,'Receipts saved once');
 echo "editor-server: OK\n";
}finally{unset($db);foreach(glob($dir.'/*')?:[] as $p)unlink($p);rmdir($dir);}
