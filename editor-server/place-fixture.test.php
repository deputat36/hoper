<?php
// Synthetic fixture only, emitted to stdout for integration testing.
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/place-editor.php';
$root=dirname(__DIR__);$sha=$argv[1]??'';$catalog=catalog_parse(file_get_contents($root.'/data/catalog.js'),$sha);
$catalog['visits']=json_decode(file_get_contents($root.'/data/place-visits.json'),true,512,JSON_THROW_ON_ERROR);
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);migrate($db);place_migrate($db);
$db->prepare('INSERT INTO editors(login,password_hash) VALUES(?,?)')->execute(['fixture','not-a-password']);
$target='bsk-museum';$draft=place_draft_new($db,1,$catalog,['mode'=>'edit','place_id'=>$target]);
$f=['field'=>'hours','text'=>'CI fixture only — not published','label'=>'CI fixture source','url'=>'https://example.org/fixture','checked'=>'2026-01-01','confirmed'=>'1'];
place_mutate($db,1,$draft,1,'place-fact',$f,$catalog);
$patch=place_patch(place_draft($db,$draft),$catalog);
$new=place_draft_new($db,1,$catalog,['mode'=>'new']);
place_mutate($db,1,$new,1,'place-header',['name'=>'CI fixture place — not published','category'=>'history','region'=>'Воронежская область','area'=>'Борисоглебский городской округ','locality'=>'Борисоглебск','intro'=>'CI fixture only','see'=>'CI fixture only','visit'=>'CI fixture only','access'=>'verify'],$catalog);
place_mutate($db,1,$new,2,'place-fact',array_replace($f,['field'=>'period']),$catalog);
$created=place_patch(place_draft($db,$new),$catalog);
$patch['sources']+=$created['sources'];$patch['create']=$created['create'];
echo json_encode($patch,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
