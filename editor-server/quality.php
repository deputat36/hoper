<?php
declare(strict_types=1);
// Editorial priorities, not visitor safety ratings or an assessment of truth.
const QUALITY_TTL=['hours'=>90,'tickets'=>90,'price'=>90,'booking'=>90,'contacts'=>180,'checkin'=>180,'program'=>30,'season'=>180,'permit'=>180,'restrictions'=>180,'swimming'=>90,'services'=>90];
const QUALITY_CRITICAL=['permit','restrictions','swimming','booking','hours','start','arrival','tickets'];
function quality_profiles():array{
 return json_decode(file_get_contents(__DIR__.'/quality-profiles.json'),true,512,JSON_THROW_ON_ERROR);
}
function quality_profile(array $p,array $c,array $profiles):?array{
 $inline=$p['profileKey']??'';$declared=$c['profiles'][$p['id']]??'';
 if($inline!==''&&$declared!==''&&$inline!==$declared)return null;
 $key=$inline!==''?$inline:$declared;
 return $profiles[$key]??null;
}
function quality_date(string $s):bool{
 return preg_match('/^\d{4}-\d{2}-\d{2}$/D',$s)&&checkdate((int)substr($s,5,2),(int)substr($s,8,2),(int)substr($s,0,4));
}
function quality_rows(array $c,string $today):array{
 if(!quality_date($today)||!isset($c['profiles'],$c['visits']['places'],$c['visits']['sources']))throw new InvalidArgumentException('Обновите каталог для проверки качества.');
 $profiles=quality_profiles();$routes=[];$featured=array_fill_keys($c['featured']??[],true);
 foreach($c['routes']??[] as $r)foreach($r['stops']??[] as $pid)$routes[$pid]=true;
 $rows=[];$now=new DateTimeImmutable($today,new DateTimeZone('UTC'));
 foreach($c['places'] as $pid=>$p){
  $profile=quality_profile($p,$c,$profiles);$facts=$c['visits']['places'][$pid]['facts']??[];$sources=$c['visits']['sources'];$issues=[];$present=0;$total=count($profile['priorities']??[]);
  $add=function(string $kind,string $key,string $label,int $weight)use(&$issues){$issues[]=['kind'=>$kind,'key'=>$key,'label'=>$label,'weight'=>$weight];};
  if(!$profile)$add('profile','profile','Уточнить профиль объекта',3);
  foreach($profile['priorities']??[] as $key){
   $f=$facts[$key]??null;$source=$f?$sources[$f['source']??'']??null:null;
   $weight=in_array($key,QUALITY_CRITICAL,true)?3:1;
   if(!$f||trim($f['text']??'')===''){$add('missing',$key,'Уточнить: '.(PLACE_FIELDS[$key]??$key),$weight);continue;}
   $checked=$source['checked']??'';
   if(!$source||!media_https($source['url']??'')||!quality_date($checked)||$checked>$today){$add('source',$key,'Проверить источник: '.(PLACE_FIELDS[$key]??$key),3);continue;}
   $present++;
   if(isset(QUALITY_TTL[$key])&&$now->diff(new DateTimeImmutable($checked,new DateTimeZone('UTC')))->days>QUALITY_TTL[$key])$add('stale',$key,'Перепроверить: '.(PLACE_FIELDS[$key]??$key).' ('.$checked.')',$weight);
  }
  if(empty($p['mapPoint']))$add('map','map','Нет проверяемой точки карты',4);
  elseif(($p['precision']??'')!=='place')$add('map','map','Только ориентир по населённому пункту',3);
  if(($p['access']??'')==='verify')$add('access','access','Уточнить условия доступа',4);
  if(empty($p['cover']))$add('photo','cover',!empty($p['gallery'])?'Есть галерея, но нет обложки':'Нет документальной фотографии',2);
  if(!$issues)continue;
  $score=array_sum(array_column($issues,'weight'))+(isset($featured[$pid])?3:0)+(isset($routes[$pid])?2:0);
  $rows[]=['id'=>$pid,'name'=>$p['name'],'locality'=>$p['locality'],'region'=>$p['region'],'category'=>$p['category'],'profile'=>$profile['label']??'Не определён','present'=>$present,'total'=>$total,'score'=>$score,'issues'=>$issues,'featured'=>isset($featured[$pid]),'route'=>isset($routes[$pid])];
 }
 usort($rows,fn($a,$b)=>$b['score']<=>$a['score']?:strcmp($a['id'],$b['id']));return $rows;
}
function quality_filter(array $rows,string $search,string $category,string $kind,string $region):array{
 $q=place_norm($search);
 return array_values(array_filter($rows,function($r)use($q,$category,$kind,$region){
  return ($category===''||$r['category']===$category)&&($region===''||$r['region']===$region)&&($kind===''||in_array($kind,array_column($r['issues'],'kind'),true))&&($q===''||str_contains(place_norm($r['name'].' '.$r['locality'].' '.$r['id']),$q));
 }));
}
function quality_export(array $c,array $rows,string $today):array{
 return ['schema'=>'prikhoperye-quality-research-v1','base'=>$c['sha'],'reviewDate'=>$today,'notice'=>'Редакционные задания, не подтверждённые факты. Проверяйте источники; не публикуйте автоматически.','places'=>array_map(fn($r)=>array_intersect_key($r,array_flip(['id','name','locality','region','profile','issues'])),$rows)];
}
