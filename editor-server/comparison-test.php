<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/links.php';require __DIR__.'/catalog.php';require __DIR__.'/comparison-editor.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);migrate($db);media_migrate($db);links_migrate($db);comparison_migrate($db);comparison_migrate($db);
$db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester','fixture']);
$c=catalog_parse('export default {"places":[{"id":"museum","name":"Музей","cover":{"asset":"old","year":1905,"title":"Архив","author":"Архив","license":"Общественное достояние"},"gallery":[{"asset":"new","year":2025,"title":"Современный снимок","author":"Фотограф","license":"CC BY 4.0"}]},{"id":"park","name":"Парк"}]};',str_repeat('a',40));
$id=comparison_new($db,1,$c,['place_id'=>'museum']);
$f=['title'=>'Сравнение','changes'=>'Описание','angle'=>'approximate','then'=>'public:old','now'=>'public:new','thenFrom'=>'1900','thenTo'=>'1910','nowFrom'=>'2025','nowTo'=>'','dateEvidence'=>'PRIVATE-EVIDENCE','note'=>'PRIVATE-NOTE','confirmed'=>'1'];
comparison_save($db,1,$id,1,$c,$f);$p=comparison_patch($db,comparison_get($db,$id),$c);
check($p['then']['fromYear']===1900&&$p['then']['toYear']===1910&&$p['now']['toYear']===2025&&!str_contains(json_encode($p),'PRIVATE-'),'Date ranges and privacy');
rejects(fn()=>comparison_save($db,1,$id,1,$c,$f),'Stale save');
$changed=$c;$changed['places']['museum']['cover']['author']='Другой автор';
rejects(fn()=>comparison_patch($db,comparison_get($db,$id),$changed),'Changed photo metadata accepted');
$changed=$c;$changed['sha']=str_repeat('b',40);rejects(fn()=>comparison_patch($db,comparison_get($db,$id),$changed),'Changed base accepted');
comparison_save($db,1,$id,2,$c,array_replace($f,['now'=>'public:old']));rejects(fn()=>comparison_patch($db,comparison_get($db,$id),$c),'Same asset accepted');
comparison_save($db,1,$id,3,$c,array_replace($f,['thenFrom'=>'1920','thenTo'=>'1930']));rejects(fn()=>comparison_patch($db,comparison_get($db,$id),$c),'Contradictory date accepted');
comparison_save($db,1,$id,4,$c,array_replace($f,['angle'=>'uncertain']));rejects(fn()=>comparison_patch($db,comparison_get($db,$id),$c),'Unknown angle accepted');
comparison_save($db,1,$id,5,$c,array_replace($f,['dateEvidence'=>'']));rejects(fn()=>comparison_patch($db,comparison_get($db,$id),$c),'Missing evidence accepted');
comparison_save($db,1,$id,6,$c,array_replace($f,['thenFrom'=>'1900','thenTo'=>'2025']));rejects(fn()=>comparison_patch($db,comparison_get($db,$id),$c),'Overlapping intervals accepted');
rejects(fn()=>comparison_ref($db,$c,'park','public:old'),'Wrong place accepted');
echo "editor-comparison: OK\n";
