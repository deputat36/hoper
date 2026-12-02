<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/place-editor.php';require __DIR__.'/assistant.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);migrate($db);place_migrate($db);assist_migrate($db);assist_migrate($db);
$db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester','fixture']);
$c=catalog_parse('export default {"places":[{"id":"museum","name":"Музей ремёсел","locality":"Борисоглебск","aliases":["Дом ремесел"]},{"id":"other","name":"Музей ремёсел","locality":"Урюпинск"}]};',str_repeat('a',40));
$c['visits']=['places'=>['museum'=>['facts'=>['hours'=>['text'=>'Старый режим','source'=>'old']]]],'sources'=>['old'=>['label'=>'Сайт','url'=>'https://example.org','checked'=>'2026-01-01']]];
check(assist_candidates($c,'ДОМ РЕМЁСЕЛ','Борисоглебск')[0]['id']==='museum','Russian alias match');
$id=place_draft_new($db,1,$c,['mode'=>'edit','place_id'=>'museum']);
$excerpt="Музей работает с 10:00 до 17:00.\nСтоимость 200 рублей.";
assist_store($db,1,$id,1,0,$c,$excerpt);$r=assist_get($db,$id);
check(count($r['body'])>=2&&str_contains(assist_prompt($excerpt),'prikhoperye-assist-v1'),'Local suggestions and prompt');
$reply=['schema'=>'prikhoperye-assist-v1','facts'=>[['field'=>'hours','text'=>'С 10:00 до 17:00','quote'=>'Музей работает с 10:00 до 17:00.']]];
$bad=$reply;$bad['facts'][0]['quote']='С 8 до 20';
rejects(fn()=>assist_import($db,1,$id,1,1,$c,json_encode($bad,JSON_UNESCAPED_UNICODE)),'Unsupported quote accepted');
$bad=$reply;$bad['facts'][0]['confirmed']=true;
rejects(fn()=>assist_import($db,1,$id,1,1,$c,json_encode($bad,JSON_UNESCAPED_UNICODE)),'Model confirmation accepted');
assist_import($db,1,$id,1,1,$c,json_encode($reply,JSON_UNESCAPED_UNICODE));
rejects(fn()=>assist_apply($db,1,$id,1,1,$c,0),'Stale review accepted');
assist_apply($db,1,$id,1,2,$c,0);$draft=place_draft($db,$id);
check($draft['body']['facts']['hours']['confirmed']===false&&$draft['body']['facts']['hours']['url']===''&&$draft['body']['previous']['hours']['text']==='Старый режим','Unconfirmed only and old fact retained');
rejects(fn()=>place_patch($draft,$c),'AI suggestion export accepted');
rejects(fn()=>assist_apply($db,1,$id,2,2,$c,0),'Existing draft field overwritten');
$next=$c;$next['sha']=str_repeat('b',40);rejects(fn()=>assist_store($db,1,$id,2,2,$next,$excerpt),'Stale snapshot accepted');
echo "editor-assistant: OK\n";
