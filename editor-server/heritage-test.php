<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/place-editor.php';require __DIR__.'/heritage-editor.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);migrate($db);heritage_migrate($db);heritage_migrate($db);
$db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester','fixture']);
$c=catalog_parse('export default {"places":[{"id":"museum","name":"Музей"},{"id":"park","name":"Парк"}],"routes":[]};',str_repeat('a',40));
$c['visits']=['places'=>['museum'=>['facts'=>['period'=>['text'=>'1913–1915','source'=>'site']]]],'sources'=>['site'=>['label'=>'Сайт','url'=>'https://example.org/fixture','checked'=>'2026-01-01']]];
$c['history']=['people'=>['people'=>[]],'timeline'=>['events'=>[]],'articles'=>['articles'=>[]]];
$d=heritage_new($db,1,$c,['kind'=>'people']);
heritage_mutate($db,1,$d,1,'heritage-header',['name'=>'Тестовая личность','role'=>'Писатель','summary'=>'Описание','aliases'=>"Имя\nПсевдоним",'note'=>'PRIVATE-NOTE']);
heritage_mutate($db,1,$d,2,'heritage-link',['placeId'=>'museum','relation'=>'lived_at','fact'=>'period']);
rejects(fn()=>heritage_patch(heritage_get($db,$d),$c),'Unconfirmed export');
heritage_mutate($db,1,$d,3,'heritage-confirm',['confirmed'=>'1']);
$p=heritage_patch(heritage_get($db,$d),$c);
check(count($p['record']['aliases'])===2&&!str_contains(json_encode($p),'PRIVATE-NOTE'),'Aliases and privacy');
rejects(fn()=>heritage_mutate($db,1,$d,3,'heritage-remove',['index'=>'0']),'Stale edit');
$c['history']['people']['people'][]=$p['record'];
$t=heritage_new($db,1,$c,['kind'=>'timeline']);
$f=['title'=>'Событие','placeId'=>'museum','fact'=>'period','kind'=>'construction','precision'=>'range','year'=>'1913','endYear'=>'1915'];
heritage_mutate($db,1,$t,1,'heritage-header',$f);$p=heritage_patch(heritage_get($db,$t),$c,false);
check($p['record']['endYear']===1915,'Date range');
heritage_mutate($db,1,$t,2,'heritage-header',array_replace($f,['endYear'=>'1916']));
rejects(fn()=>heritage_patch(heritage_get($db,$t),$c,false),'Unsupported year accepted');
$a=heritage_new($db,1,$c,['kind'=>'articles']);
heritage_mutate($db,1,$a,1,'heritage-header',['title'=>'Статья','summary'=>'Описание','category'=>'История','personIds'=>[$c['history']['people']['people'][0]['id']]]);
$s=['index'=>'0','heading'=>'Раздел','text'=>'Текст','ref_place'=>['museum'],'ref_fact'=>['period']];
heritage_mutate($db,1,$a,2,'heritage-section',$s);$p=heritage_patch(heritage_get($db,$a),$c,false);
check(count($p['record']['sections'])===1,'Article section');
heritage_mutate($db,1,$a,3,'heritage-section',array_replace($s,['index'=>'1']));
rejects(fn()=>heritage_patch(heritage_get($db,$a),$c,false),'Duplicate evidence accepted');
heritage_mutate($db,1,$a,4,'heritage-remove',['index'=>'1']);
heritage_mutate($db,1,$a,5,'heritage-confirm',['confirmed'=>'1']);
$next=$c;$next['sha']=str_repeat('b',40);rejects(fn()=>heritage_patch(heritage_get($db,$a),$next),'Stale catalog');
check(heritage_patch(heritage_get($db,$a),$c)['kind']==='articles','Article export');
echo "editor-heritage: OK\n";
