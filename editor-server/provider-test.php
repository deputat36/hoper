<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/place-editor.php';require __DIR__.'/provider-editor.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);migrate($db);provider_migrate($db);provider_migrate($db);
$db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester','fixture']);
$sha=str_repeat('a',40);$c=catalog_parse('export default {"places":[{"id":"museum","name":"Музей"},{"id":"park","name":"Парк"}]};',$sha);
$c['visits']=['places'=>['museum'=>['facts'=>['hours'=>['text'=>'По записи','source'=>'site']]],'park'=>['facts'=>['booking'=>['text'=>'Запись','source'=>'site']]]],'sources'=>['site'=>['label'=>'Сайт','url'=>'https://example.org','checked'=>'2026-01-01']]];
$c['providers']=['schemaVersion'=>1,'organizations'=>[['id'=>'org-museum','placeId'=>'museum','source'=>'site']],'services'=>[]];
$org=provider_new($db,1,$c,['kind'=>'organizations']);provider_save($db,1,$org,1,['placeId'=>'museum','source'=>'site','confirmed'=>'1']);
provider_save($db,1,$org,2,['placeId'=>'museum','source'=>'site','confirmed'=>'1']);
rejects(fn()=>provider_patch(provider_get($db,$org),$c),'Duplicate org accepted');
provider_save($db,1,$org,3,['placeId'=>'park','source'=>'site','confirmed'=>'1','note'=>'PRIVATE-NOTE']);
rejects(fn()=>provider_patch(provider_get($db,$org),$c),'Changed place evidence must be reselected');
provider_save($db,1,$org,4,['placeId'=>'park','source'=>'site','confirmed'=>'1','note'=>'PRIVATE-NOTE']);
$p=provider_patch(provider_get($db,$org),$c);check($p['previous']===null&&!str_contains(json_encode($p),'PRIVATE-NOTE'),'Private fields excluded');
$svc=provider_new($db,1,$c,['kind'=>'services']);
$f=['placeId'=>'museum','providerId'=>'org-museum','kind'=>'excursion','name'=>'Экскурсия','factKeys'=>['hours'],'confirmed'=>'1','note'=>'PRIVATE-NOTE'];
provider_save($db,1,$svc,1,array_replace($f,['factKeys'=>['tickets']]));
rejects(fn()=>provider_patch(provider_get($db,$svc),$c),'Unsupported evidence accepted');
provider_save($db,1,$svc,2,$f);$p=provider_patch(provider_get($db,$svc),$c);
check($p['record']['factKeys']===['hours']&&!str_contains(json_encode($p),'PRIVATE-NOTE'),'Evidence preserved');
rejects(fn()=>provider_save($db,1,$svc,2,$f),'Stale save accepted');
$next=$c;$next['sha']=str_repeat('b',40);rejects(fn()=>provider_patch(provider_get($db,$svc),$next),'Stale revision accepted');
$dup=$c;$dup['providers']['services'][]=array_replace($p['record'],['id'=>'svc-other','name'=>'ЭКСКУРСИЯ']);rejects(fn()=>provider_patch(provider_get($db,$svc),$dup),'Duplicate service accepted');
echo "editor-provider: OK\n";
