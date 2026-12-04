<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/place-editor.php';require __DIR__.'/plan-editor.php';require __DIR__.'/video-editor.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$data=video_catalog_parse(file_get_contents(dirname(__DIR__).'/data/videos.js'));
check(count($data['videos'])>=1&&isset($data['contributors']['alisher-sharipov']),'Read real JS catalog without execution');
try{video_catalog_parse('export default {contributors:{},videos:[],playlists:[]}; alert(1)');throw new LogicException('Code accepted');}catch(RuntimeException $e){}
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);migrate($db);video_migrate($db);video_migrate($db);
$db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester','fixture']);
$c=catalog_parse('export default {"places":[{"id":"museum","name":"Музей"},{"id":"park","name":"Парк"}],"routes":[{"id":"route-fixture"}]};',str_repeat('a',40));
$c['video']=['contributors'=>['author'=>['name'=>'Автор']],'videos'=>[],'playlists'=>[]];
$id=video_new($db,1,$c,['kind'=>'videos']);
$f=['title'=>'Тест','description'=>'Описание','source'=>'https://vkvideo.ru/video-123_456','contributorId'=>'author','placeIds'=>['museum','park'],'routeIds'=>['route-fixture'],'order'=>'10','durationSeconds'=>'','published'=>'1','confirmed'=>'1','checked'=>'2026-01-01','note'=>'PRIVATE-NOTE','evidence'=>'PRIVATE-PERMISSION'];
video_save($db,1,$id,1,array_replace($f,['evidence'=>'']));rejects(fn()=>video_patch(video_get($db,$id),$c),'Missing permission accepted');
video_save($db,1,$id,2,$f);$p=video_patch(video_get($db,$id),$c);
check(count($p['record']['placeIds'])===2&&$p['record']['externalOnly']&&!isset($p['record']['durationSeconds'])&&!str_contains(json_encode($p),'PRIVATE-'),'Links, duration and privacy');
$dup=$c;$dup['video']['videos'][]=array_replace($p['record'],['id'=>'other','source'=>'https://vk.com/video-123_456']);
rejects(fn()=>video_patch(video_get($db,$id),$dup),'Cross-host duplicate accepted');
rejects(fn()=>video_save($db,1,$id,2,$f),'Stale save');
video_save($db,1,$id,3,array_replace($f,['source'=>'https://evil.example/video-123_456']));rejects(fn()=>video_patch(video_get($db,$id),$c),'Untrusted host accepted');
video_save($db,1,$id,4,array_replace($f,['source'=>'https://vkvideo.ru/video-123_456?hash=private']));rejects(fn()=>video_patch(video_get($db,$id),$c),'Private query accepted');
video_save($db,1,$id,5,array_replace($f,['placeIds'=>[],'routeIds'=>[]]));rejects(fn()=>video_patch(video_get($db,$id),$c),'Unlinked publication');
echo "editor-video: OK\n";
