<?php
declare(strict_types=1);
require __DIR__.'/lib.php';require __DIR__.'/media.php';require __DIR__.'/catalog.php';require __DIR__.'/place-editor.php';require __DIR__.'/quality.php';
function check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
$c=catalog_parse('export default {"places":[{"id":"museum","name":"Музей ремёсел","locality":"Борисоглебск","category":"museums","region":"Воронежская область","precision":"place","lat":51.3,"lon":42.1,"access":"schedule","cover":{"asset":"museum-photo"}},{"id":"reserve","name":"Заповедник","locality":"Варварино","category":"nature","region":"Воронежская область","precision":"locality","lat":51.2,"lon":41.9,"access":"restricted"},{"id":"unknown","name":"Место без профиля","category":"history","access":"verify"}],"routes":[{"stops":["reserve"]}],"featured":["museum"]};',str_repeat('a',40));
$c['profiles']=['museum'=>'museum','reserve'=>'reserve'];
$c['visits']=['places'=>['museum'=>['facts'=>['hours'=>['text'=>'По расписанию','source'=>'old'],'tickets'=>['text'=>'200 рублей','source'=>'recent'],'accessibility'=>['text'=>'Уточнить','source'=>'bad']]],'reserve'=>['facts'=>['permit'=>['text'=>'По разрешению','source'=>'recent']]]],'sources'=>['old'=>['url'=>'https://example.org','checked'=>'2026-01-01'],'recent'=>['url'=>'https://example.org','checked'=>'2026-11-30'],'bad'=>['url'=>'https://example.org','checked'=>'2026-02-31']]];
$rows=quality_rows($c,'2026-12-02');$byId=array_column($rows,null,'id');$m=$byId['museum'];$r=$byId['reserve'];$u=$byId['unknown'];
check(count(quality_profiles())===25,'Expected profile rules');
check($m['present']===2&&$m['total']===6,'Count backed relevant fields only');
check(in_array('stale',array_column($m['issues'],'kind'),true)&&in_array('source',array_column($m['issues'],'kind'),true),'Freshness and malformed dates');
check(!in_array('permit',array_column($m['issues'],'key'),true),'Museum not penalized for permits');
check(!in_array('exhibition',array_column($r['issues'],'key'),true)&&$r['route'],'Reserve uses its own profile');
check(!in_array('permit',array_column($r['issues'],'key'),true),'Existing permit not treated as missing');
check(in_array('map',array_column($r['issues'],'kind'),true),'Locality coordinate flagged without implying navigability');
check($u['total']===0&&in_array('profile',array_column($u['issues'],'kind'),true),'Unknown profile is not guessed');
check(count(quality_filter($rows,'РЕМЕСЕЛ','museums','stale','Воронежская область'))===1,'Russian normalized filtering');
check(count(quality_filter($rows,'','nature','photo',''))===1,'Category and issue filter');
$p=quality_export($c,$rows,'2026-12-02');
check($p['base']===$c['sha']&&count($p['places'])===3&&!isset($p['places'][0]['score']),'Research packet excludes internal ranking');
echo "editor-quality: OK\n";
