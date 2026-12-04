<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/place-editor.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$dir=sys_get_temp_dir().'/editor-place-'.ident();mkdir($dir,0700);
try{
 $db=db($dir);migrate($db);place_migrate($db);place_migrate($db);
 $db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester',password_hash('test-password-1234',PASSWORD_DEFAULT)]);
 $sha=str_repeat('a',40);$c=catalog_parse('export default {"places":[{"id":"museum","name":"Музей","locality":"Борисоглебск","category":"museums","region":"Воронежская область","area":"БГО"}]};',$sha);
 $old=['text'=>'Старый режим','source'=>'old-source'];$c['visits']=['places'=>['museum'=>['facts'=>['hours'=>$old]]],'sources'=>['old-source'=>['label'=>'Сайт','url'=>'https://example.org/hours','checked'=>'2026-01-01']]];
 $id=place_draft_new($db,1,$c,['mode'=>'edit','place_id'=>'museum']);
 $f=['field'=>'hours','text'=>'Новый режим','label'=>'Сайт музея','url'=>'https://example.org/hours','checked'=>'2026-01-01','confirmed'=>'1'];
 place_mutate($db,1,$id,1,'place-header',['note'=>'PRIVATE-NOTE'],$c);
 place_mutate($db,1,$id,2,'place-fact',$f,$c);
 rejects(fn()=>place_mutate($db,1,$id,2,'place-fact',$f,$c),'Stale edit accepted');
 place_mutate($db,1,$id,3,'place-fact',array_replace($f,['field'=>'tickets','text'=>'Условия билетов','confirmed'=>'']),$c);
 rejects(fn()=>place_patch(place_draft($db,$id),$c),'Unverified fact accepted');
 place_mutate($db,1,$id,4,'place-fact',array_replace($f,['field'=>'tickets','text'=>'Условия билетов']),$c);
 $patch=place_patch(place_draft($db,$id),$c);
 check($patch['update'][0]['previous_facts']['hours']===$old,'Previous fact retained');
 check(count($patch['sources'])===2&&!str_contains(json_encode($patch),'PRIVATE-NOTE'),'Source and privacy boundary');
 $next=$c;$next['sha']=str_repeat('b',40);
 rejects(fn()=>place_patch(place_draft($db,$id),$next),'Stale catalog accepted');
 $conflict=$next;$conflict['visits']['places']['museum']['facts']['hours']['text']='Другой режим';
 rejects(fn()=>place_mutate($db,1,$id,5,'place-rebase',[],$conflict),'Concurrent public change accepted');
 place_mutate($db,1,$id,5,'place-rebase',[],$next);
 rejects(fn()=>place_patch(place_draft($db,$id),$next),'Rebase did not reset confirmations');
 $n=place_draft_new($db,1,$next,['mode'=>'new']);
 $p=['name'=>'Новое место','category'=>'history','region'=>'Воронежская область','area'=>'БГО','locality'=>'Борисоглебск','address'=>'','intro'=>'Описание','see'=>'Что увидеть','visit'=>'Условия','access'=>'verify'];
 place_mutate($db,1,$n,1,'place-header',$p,$next);
 place_mutate($db,1,$n,2,'place-fact',array_replace($f,['field'=>'period']),$next);
 $patch=place_patch(place_draft($db,$n),$next);
 check(count($patch['create'])===1&&!isset($patch['create'][0]['place']['lat']),'New place without invented coordinates');
 place_mutate($db,1,$n,3,'place-header',array_replace($p,['name'=>'МУЗЕЙ']),$next);
 rejects(fn()=>place_patch(place_draft($db,$n),$next),'Duplicate place accepted');
 echo "editor-place: OK\n";
}finally{unset($db);foreach(glob($dir.'/*')?:[] as $p)unlink($p);rmdir($dir);}
