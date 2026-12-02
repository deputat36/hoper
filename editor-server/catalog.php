<?php
declare(strict_types=1);
// Fixed public GitHub endpoints; no editor-supplied network URLs.
function catalog_parse(string $raw,string $sha):array{
 if(!preg_match('/^[a-f0-9]{40}$/D',$sha))throw new RuntimeException('Invalid catalog revision');
 $raw=trim($raw);$prefix='export default ';
 if(!str_starts_with($raw,$prefix)||!str_ends_with($raw,';'))throw new RuntimeException('Unknown catalog format');
 $data=json_decode(substr($raw,strlen($prefix),-1),true,512,JSON_THROW_ON_ERROR);
 if(!is_array($data['places']??null)||count($data['places'])<1||count($data['places'])>20000)throw new RuntimeException('Invalid places');
 $places=[];
 foreach($data['places'] as $p){
  $id=$p['id']??null;
  if(!is_string($id)||!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',$id)||isset($places[$id])||!is_string($p['name']??null)||trim($p['name'])==='')throw new RuntimeException('Invalid place identity');
  $row=['id'=>$id,'name'=>$p['name']];
  foreach(['locality','area','region','address','category','intro','see','visit','access','lodgingType','official'] as $k)$row[$k]=is_string($p[$k]??null)?$p[$k]:'';
  $row['aliases']=array_values(array_filter(is_array($p['aliases']??null)?$p['aliases']:[],'is_string'));
  $row['cover']=is_array($p['cover']??null)?$p['cover']:null;
  $row['gallery']=is_array($p['gallery']??null)?$p['gallery']:[];
  $row['profileKey']=is_string($p['profileKey']??null)?$p['profileKey']:'';
  $row['precision']=is_string($p['precision']??null)?$p['precision']:'unknown';
  $row['mapPoint']=in_array($row['precision'],['place','locality'],true)&&(is_int($p['lat']??null)||is_float($p['lat']??null))&&(is_int($p['lon']??null)||is_float($p['lon']??null))&&abs((float)$p['lat'])<=90&&abs((float)$p['lon'])<=180&&((float)$p['lat']!=0||(float)$p['lon']!=0);
  $row['nav']=($p['nav']??false)===true;
  $places[$id]=$row;
 }
 uasort($places,fn($a,$b)=>strcmp($a['name'],$b['name']));
 return ['sha'=>$sha,'fetched_at'=>now_utc(),'places'=>$places,'routes'=>$data['routes']??[],'featured'=>$data['featured']??[]];
}
function catalog_http(string $url,int $max):string{
 if(!extension_loaded('curl'))throw new RuntimeException('cURL required');
 $ch=curl_init($url);$body='';
 curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>false,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>15,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_USERAGENT=>'Prikhoperye-Editor/1.0',CURLOPT_HTTPHEADER=>['Accept: application/json, text/plain'],CURLOPT_WRITEFUNCTION=>function($ch,$part)use(&$body,$max){if(strlen($body)+strlen($part)>$max)return 0;$body.=$part;return strlen($part);}]);
 try{if(curl_exec($ch)!==true||curl_getinfo($ch,CURLINFO_RESPONSE_CODE)!==200)throw new RuntimeException('GitHub catalog unavailable');return $body;}finally{curl_close($ch);}
}
function catalog_refresh(string $dir):array{
 $commit=json_decode(catalog_http('https://api.github.com/repos/deputat36/hoper/commits/main',2*1048576),true,512,JSON_THROW_ON_ERROR);
 $sha=$commit['sha']??'';if(!is_string($sha)||!preg_match('/^[a-f0-9]{40}$/D',$sha))throw new RuntimeException('Invalid commit SHA');
 $snapshot=catalog_parse(catalog_http('https://raw.githubusercontent.com/deputat36/hoper/'.$sha.'/data/catalog.js',12*1048576),$sha);
 $visits=json_decode(catalog_http('https://raw.githubusercontent.com/deputat36/hoper/'.$sha.'/data/place-visits.json',12*1048576),true,512,JSON_THROW_ON_ERROR);
 if(!is_array($visits['places']??null)||!is_array($visits['sources']??null))throw new RuntimeException('Invalid editorial snapshot');
 $providers=json_decode(catalog_http('https://raw.githubusercontent.com/deputat36/hoper/'.$sha.'/data/providers.json',4*1048576),true,512,JSON_THROW_ON_ERROR);
 if(($providers['schemaVersion']??null)!==1||!is_array($providers['organizations']??null)||!is_array($providers['services']??null))throw new RuntimeException('Invalid provider snapshot');
 $events=json_decode(catalog_http('https://raw.githubusercontent.com/deputat36/hoper/'.$sha.'/data/events.json',4*1048576),true,512,JSON_THROW_ON_ERROR);
 if(($events['schemaVersion']??null)!==1||!is_array($events['events']??null)||!is_array($events['occurrences']??null))throw new RuntimeException('Invalid event snapshot');
 $history=[];
 foreach(['people'=>'historical-people.json','timeline'=>'historical-timeline.json','articles'=>'articles.json'] as $key=>$file){
  $data=json_decode(catalog_http('https://raw.githubusercontent.com/deputat36/hoper/'.$sha.'/data/'.$file,4*1048576),true,512,JSON_THROW_ON_ERROR);
  if(($data['schemaVersion']??null)!==1||!is_array($data[$key==='timeline'?'events':$key]??null))throw new RuntimeException('Invalid historical snapshot');
  $history[$key]=$data;
 }
 $registry=trim(catalog_http('https://raw.githubusercontent.com/deputat36/hoper/'.$sha.'/data/entity-registry.js',4*1048576));
 if(!str_starts_with($registry,'export default ')||!str_ends_with($registry,';'))throw new RuntimeException('Invalid profile registry');
 $registry=json_decode(substr($registry,15,-1),true,512,JSON_THROW_ON_ERROR);
 if(!is_array($registry['placeProfiles']??null))throw new RuntimeException('Invalid profile registry');
 $snapshot['profiles']=$registry['placeProfiles'];
 $snapshot['video']=video_catalog_parse(catalog_http('https://raw.githubusercontent.com/deputat36/hoper/'.$sha.'/data/videos.js',4*1048576));
 $snapshot['visits']=$visits;$snapshot['providers']=$providers;$snapshot['events']=$events;$snapshot['history']=$history;
 $temp=tempnam($dir,'catalog-');if($temp===false)throw new RuntimeException('Cannot write catalog');
 try{
  if(file_put_contents($temp,json_encode($snapshot,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR))===false||!chmod($temp,0600)||!rename($temp,$dir.'/catalog.json'))throw new RuntimeException('Cannot install catalog');
 }finally{if(is_file($temp))unlink($temp);}
 return $snapshot;
}
function catalog_read(string $dir):?array{
 $path=$dir.'/catalog.json';if(!is_file($path))return null;
 $data=json_decode(file_get_contents($path),true,512,JSON_THROW_ON_ERROR);
 if(!is_array($data['places']??null)||!preg_match('/^[a-f0-9]{40}$/D',$data['sha']??''))throw new RuntimeException('Invalid cached catalog');
 return $data;
}
function catalog_input(?array $snapshot,array $input,string $previous=''):array{
 $id=field($input,'place_id',160);
 if($id==='')return $input;
 $p=$snapshot['places'][$id]??null;
 // An existing link may be retained offline, but new unverified IDs are not allowed.
 if(!$p){if($id===$previous)return $input;throw new InvalidArgumentException('Выберите место из каталога или оставьте его неопределённым.');}
 $input['place_name']=$p['name'];return $input;
}
function catalog_label(array $p):string{return implode(' · ',array_filter([$p['name'],$p['locality'],$p['address']]));}
function catalog_select(?array $snapshot,string $selected='',string $name='place_id',bool $multiple=false):void{
 $attrs=$multiple?' multiple size="7"':'';
 echo '<div class="catalog-picker"><label>Поиск места<input type="search" class="catalog-search" placeholder="Название, село, адрес" autocomplete="off"></label><label>'.($multiple?'Связанные места (можно несколько)':'Место из каталога').'<select class="catalog-options" name="'.h($name).'"'.$attrs.'>';
 if(!$multiple)echo '<option value="">Не определено / новое место</option>';
 if($selected!==''&&!isset($snapshot['places'][$selected]))echo '<option value="'.h($selected).'" selected>'.h($selected).' (нужно обновить каталог)</option>';
 foreach($snapshot['places']??[] as $p){
  $search=implode(' ',[$p['name'],$p['locality'],$p['area'],$p['region'],$p['address'],...$p['aliases']]);
  echo '<option value="'.h($p['id']).'" data-search="'.h($search).'"'.($p['id']===$selected?' selected':'').'>'.h(catalog_label($p)).'</option>';
 }
 echo '</select></label></div>';
}

 // Read the existing data-only JS literal without executing JavaScript.
function video_catalog_parse(string $raw):array{
 $raw=trim($raw);$offset=0;$out='';$started=false;
 $pattern='~\G(?:\s+|//[^\r\n]*|/\*[\s\S]*?\*/|("(?:[^"\\\\]|\\\\.)*")|([A-Za-z_][A-Za-z0-9_]*)(?=\s*:)|(true|false|null)\b|(-?(?:0|[1-9][0-9]*))|([{}\[\]:,;])|(export\s+default\b))~';
 while($offset<strlen($raw)){
  if(!preg_match($pattern,$raw,$m,PREG_UNMATCHED_AS_NULL,$offset))throw new RuntimeException('Unsupported video catalog syntax');
  $offset+=strlen($m[0]);
  if(($m[6]??null)!==null){if($started||$out!=='')throw new RuntimeException('Unexpected export');$started=true;continue;}
  if(!isset($m[1])&&!isset($m[2])&&!isset($m[3])&&!isset($m[4])&&!isset($m[5]))continue;
  if(!$started)throw new RuntimeException('Expected export default');
  if(isset($m[1]))$out.=$m[1];
  elseif(isset($m[2]))$out.=json_encode($m[2],JSON_THROW_ON_ERROR);
  elseif(isset($m[3]))$out.=$m[3];
  elseif(isset($m[4]))$out.=$m[4];
  elseif($m[5]===';'){if(trim(substr($raw,$offset))!=='')throw new RuntimeException('Unexpected trailing code');break;}
  else $out.=$m[5];
 }
 $data=json_decode($out,true,512,JSON_THROW_ON_ERROR);
 if(!$started||!is_array($data['contributors']??null)||!is_array($data['videos']??null)||!is_array($data['playlists']??[]))throw new RuntimeException('Invalid video catalog');
 return $data;
}
