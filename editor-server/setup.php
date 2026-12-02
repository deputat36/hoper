<?php
declare(strict_types=1);
require __DIR__.'/lib.php';
require __DIR__.'/media.php';
require __DIR__.'/links.php';
require __DIR__.'/release.php';
require __DIR__.'/place-editor.php';
require __DIR__.'/provider-editor.php';
require __DIR__.'/plan-editor.php';
require __DIR__.'/heritage-editor.php';
require __DIR__.'/video-editor.php';
require __DIR__.'/comparison-editor.php';
require __DIR__.'/assistant.php';
require __DIR__.'/tasks.php';
require __DIR__.'/partners.php';
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
umask(0077);
try{
    $login=$argv[1]??'';
    $migrateOnly=$login==='--migrate-only';
    if($migrateOnly){
        $dir=private_dir();
        if(!is_file($dir.'/editor.sqlite'))throw new InvalidArgumentException('Initial setup required.');
    }else{
    if(!preg_match('/^[a-zA-Z0-9._-]{3,64}$/D',$login))throw new InvalidArgumentException('Usage: php setup.php LOGIN (password on stdin)');
    $password=rtrim((string)fgets(STDIN,1025),"\r\n");
    if(strlen($password)<14||strlen($password)>72)throw new InvalidArgumentException('Password must be 14–72 bytes.');
    $dir=private_dir();
    }
    foreach(['photos','sessions'] as $name){$p=$dir.'/'.$name;if(!is_dir($p)&&!mkdir($p,0700))throw new RuntimeException('Cannot create '.$name);}
    $db=db($dir);migrate($db);media_migrate($db);links_migrate($db);release_migrate($db);place_migrate($db);provider_migrate($db);plan_migrate($db);heritage_migrate($db);video_migrate($db);comparison_migrate($db);assist_migrate($db);task_migrate($db);partner_migrate($db);media_dir($dir);release_dir($dir);
    if($migrateOnly){fwrite(STDOUT,"Schema updated without changing accounts.\n");exit;}
    $hash=password_hash($password,PASSWORD_DEFAULT);
    $db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?) ON CONFLICT(login) DO UPDATE SET password_hash=excluded.password_hash,enabled=1')->execute([$login,$hash]);
    chmod($dir.'/editor.sqlite',0600);
    fwrite(STDOUT,"Editor configured.\n");
}catch(Throwable $e){fwrite(STDERR,$e->getMessage()."\n");exit(1);}
