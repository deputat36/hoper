<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/place-editor.php';require __DIR__.'/plan-editor.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);migrate($db);plan_migrate($db);plan_migrate($db);
$db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester','fixture']);
$c=catalog_parse('export default {"places":[{"id":"museum","name":"Музей","region":"Воронежская область"},{"id":"park","name":"Парк","region":"Саратовская область"}],"routes":[]};',str_repeat('a',40));
$c['visits']=['places'=>[],'sources'=>[]];$c['events']=['events'=>[],'occurrences'=>[],'schemaVersion'=>1];
$source=['url'=>'https://example.org/fixture','label'=>'Источник','checked'=>'2026-01-01','confirmed'=>'1','note'=>'PRIVATE-NOTE'];
$r=plan_new($db,1,$c,['kind'=>'route']);$route=$source+['name'=>'Маршрут','area'=>'Территория','summary'=>'Описание','visit'=>'Условия','stops'=>['museum','park'],'minutes'=>['','45']];
plan_save($db,1,$r,1,$route,$c);$p=plan_patch(plan_get($db,$r),$c);
check($p['proposal']['stops']===['museum','park']&&$p['proposal']['timing']['museum']===null&&$p['proposal']['timing']['park']===45,'Optional duration preserved');
check(!str_contains(json_encode($p),'PRIVATE-NOTE'),'Private fields excluded');
rejects(fn()=>plan_save($db,1,$r,2,array_replace($route,['stops'=>['museum','museum']]),$c),'Duplicate stops accepted');
rejects(fn()=>plan_save($db,1,$r,1,$route,$c),'Stale edit accepted');
$id=plan_new($db,1,$c,['kind'=>'event']);$event=$source+['title'=>'Событие','event_kind'=>'Концерт','venueId'=>'park','age'=>'','start_local'=>'2026-12-20T14:00','end_local'=>'','status'=>'scheduled'];
plan_save($db,1,$id,1,$event,$c);$p=plan_patch(plan_get($db,$id),$c);
check($p['record']['occurrence']['start']==='2026-12-20T14:00:00+04:00'&&$p['record']['occurrence']['end']===null&&$p['record']['event']['minimumAge']===null,'Local time and unknowns');
$next=$c;$next['sha']=str_repeat('b',40);rejects(fn()=>plan_patch(plan_get($db,$id),$next),'Stale snapshot accepted');
plan_save($db,1,$id,2,array_replace($event,['end_local'=>'2026-12-20T13:00']),$c);rejects(fn()=>plan_patch(plan_get($db,$id),$c),'Invalid end accepted');
echo "editor-plan: OK\n";
