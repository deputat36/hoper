<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/place-editor.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function rejects(callable $fn,string $label):void{try{$fn();}catch(InvalidArgumentException $e){return;}throw new RuntimeException($label);}
$dir=sys_get_temp_dir().'/editor-workspace-'.ident();mkdir($dir,0700);mkdir($dir.'/photos',0700);
try{
 $db=db($dir);migrate($db);place_migrate($db);place_migrate($db);
 $db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['tester',password_hash('test-password-1234',PASSWORD_DEFAULT)]);
 $c=catalog_parse('export default {"places":[{"id":"museum","name":"Музей","locality":"Борисоглебск"},{"id":"park","name":"Парк","locality":"Чигорак"}]};',str_repeat('a',40));
 $c['visits']=['places'=>[],'sources'=>[]];
 $a=add_inbox($db,$dir,1,['place_id'=>'museum','place_name'=>'Музей','note'=>'PRIVATE-INBOX','rights'=>'unknown'],[]);
 $b=add_inbox($db,$dir,1,['place_name'=>'Неизвестный дом','note'=>'PRIVATE-SECOND','rights'=>'unknown'],[]);
 $wrong=add_inbox($db,$dir,1,['place_id'=>'park','place_name'=>'Парк','note'=>'Другой объект','rights'=>'unknown'],[]);
 $d=place_draft_new($db,1,$c,['mode'=>'edit','place_id'=>'museum','inbox_id'=>$a]);
 check(place_draft_new($db,1,$c,['mode'=>'edit','place_id'=>'museum','inbox_id'=>$a])===$d,'Reopen same material draft');
 rejects(fn()=>place_draft_new($db,1,$c,['mode'=>'edit','place_id'=>'park','inbox_id'=>$a]),'Wrong place accepted');
 rejects(fn()=>place_draft_new($db,1,$c,['mode'=>'new','inbox_id'=>$a]),'Known place duplicated');
 place_mutate($db,1,$d,1,'place-link',['inbox_id'=>$b],$c);
 check(count(place_materials($db,$d))===2,'Multiple materials linked');
 rejects(fn()=>place_mutate($db,1,$d,2,'place-link',['inbox_id'=>$wrong],$c),'Wrong material linked');
 $rows=place_draft_list($db,'МУЗЕЙ',false,1);
 check(count($rows)===1&&(int)$rows[0]['material_count']===2,'Normalized search and counts');
 place_mutate($db,1,$d,2,'place-fact',['field'=>'hours','text'=>'По записи','label'=>'Публичный источник','url'=>'https://example.org/hours','checked'=>'2026-01-01','confirmed'=>'1'],$c);
 $patch=place_patch(place_draft($db,$d),$c);
 check(!str_contains(json_encode($patch),'PRIVATE-'),'Private materials leaked');
 place_mutate($db,1,$d,3,'place-archive',[],$c);
 check(place_draft($db,$d)['archived']&&count(place_draft_list($db,'',true,1))===1&&place_draft_list($db,'',false,1)===[],'Archived list');
 rejects(fn()=>place_patch(place_draft($db,$d),$c),'Archived export allowed');
 rejects(fn()=>place_mutate($db,1,$d,4,'place-unlink',['inbox_id'=>$a],$c),'Archived edit allowed');
 place_mutate($db,1,$d,4,'place-restore',[],$c);
 place_mutate($db,1,$d,5,'place-unlink',['inbox_id'=>$b],$c);
 check(count(place_materials($db,$d))===1&&place_material($db,$b)['note']==='PRIVATE-SECOND','Unlink preserved original');
 $new=place_draft_new($db,1,$c,['mode'=>'new','inbox_id'=>$b]);
 check(place_draft($db,$new)['body']['place']['name']==='Неизвестный дом','Name prefilled');
 check(place_draft_new($db,1,$c,['mode'=>'new','inbox_id'=>$b])===$new,'Reuse new-place draft');
 echo "editor-workspace: OK\n";
}finally{unset($db);foreach(glob($dir.'/*')?:[] as $p){if(is_dir($p))rmdir($p);else unlink($p);}rmdir($dir);}
