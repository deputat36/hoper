<?php
declare(strict_types=1);
function links_migrate(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS photo_links_revision(photo_id TEXT PRIMARY KEY REFERENCES photos(id), version INTEGER NOT NULL, catalog_sha TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS photo_links(photo_id TEXT NOT NULL REFERENCES photos(id), place_id TEXT NOT NULL, preferred_cover INTEGER NOT NULL DEFAULT 0 CHECK(preferred_cover IN (0,1)), PRIMARY KEY(photo_id,place_id));");
}
function photo_links(PDO $db,string $id):array{
 $q=$db->prepare('SELECT * FROM photo_links_revision WHERE photo_id=?');$q->execute([$id]);$revision=$q->fetch();
 $q=$db->prepare('SELECT place_id,preferred_cover FROM photo_links WHERE photo_id=? ORDER BY place_id');$q->execute([$id]);$rows=$q->fetchAll();
 return ['version'=>(int)($revision['version']??0),'catalog_sha'=>$revision['catalog_sha']??'','places'=>array_column($rows,'place_id'),'covers'=>array_column(array_filter($rows,fn($r)=>(int)$r['preferred_cover']===1),'place_id')];
}
function links_save(PDO $db,string $id,int $editor,int $version,?array $catalog,array $input):void{
 if(!$catalog||($input['catalog_sha']??null)!==$catalog['sha'])throw new InvalidArgumentException('Каталог обновился или недоступен. Повторите выбор.');
 $places=$input['places']??[];$covers=$input['covers']??[];
 foreach([$places,$covers] as $list)if(!is_array($list)||count($list)>20||count(array_filter($list,'is_string'))!==count($list)||count(array_unique($list))!==count($list))throw new InvalidArgumentException('Некорректный список мест.');
 foreach($places as $place)if(!isset($catalog['places'][$place]))throw new InvalidArgumentException('Места нет в каталоге.');
 if(array_diff($covers,$places))throw new InvalidArgumentException('Обложку можно выбрать только для связанного места.');
 $db->beginTransaction();
 try{
  $p=media_photo($db,$id);if($p['state']==='published')throw new InvalidArgumentException('Фото уже опубликовано.');
  $old=photo_links($db,$id);if($old['version']!==$version)throw new InvalidArgumentException('Связи изменились. Обновите страницу.');
  $db->prepare('INSERT INTO photo_links_revision(photo_id,version,catalog_sha) VALUES(?,?,?) ON CONFLICT(photo_id) DO UPDATE SET version=excluded.version,catalog_sha=excluded.catalog_sha')->execute([$id,$version+1,$catalog['sha']]);
  $db->prepare('DELETE FROM photo_links WHERE photo_id=?')->execute([$id]);$q=$db->prepare('INSERT INTO photo_links(photo_id,place_id,preferred_cover) VALUES(?,?,?)');
  foreach($places as $place)$q->execute([$id,$place,in_array($place,$covers,true)?1:0]);
  $now=now_utc();$db->prepare('INSERT INTO photo_audit(photo_id,editor_id,created_at,action,previous_json,next_json) VALUES(?,?,?,?,?,?)')->execute([$id,$editor,$now,'links',json_encode($old,JSON_THROW_ON_ERROR),json_encode(photo_links($db,$id),JSON_THROW_ON_ERROR)]);
  if($p['state']==='accepted'){
   $db->prepare("UPDATE inbox SET state='needs-source',updated_at=?,version=version+1 WHERE id=?")->execute([$now,$p['inbox_id']]);
   $db->prepare('INSERT INTO audit(inbox_id,editor_id,created_at,previous_state,new_state,note) VALUES(?,?,?,?,?,?)')->execute([$p['inbox_id'],$editor,$now,'accepted','needs-source','Изменены связи фото']);
  }
  $db->commit();
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
function links_picker(?array $catalog,array $links,array $p):void{
 if(!$catalog){echo '<p>Загрузите каталог для выбора связей.</p>';return;}
 $selected=$links['version']?$links['places']:($p['place_id']?[$p['place_id']]:[]);
 echo '<div class="link-picker"><label>Поиск по названию, селу или адресу<input class="link-search" type="search" placeholder="Например, музей"></label><p class="muted">Отметьте связанные места. Обложка — только предложение для будущего выпуска; действующая фотография не удаляется.</p><div class="link-list">';
 foreach($selected as $id)if(!isset($catalog['places'][$id]))echo '<p class="notice">'.h($id).' — отсутствует в актуальном каталоге; при сохранении связь будет снята.</p>';
 foreach($catalog['places'] as $row){
  $id=$row['id'];$chosen=in_array($id,$selected,true);
  echo '<div class="link-row" data-search="'.h(catalog_label($row).' '.$row['area'].' '.implode(' ',$row['aliases'])).'"><label><input type="checkbox" class="link-place" name="places[]" value="'.h($id).'"'.($chosen?' checked':'').'> '.h(catalog_label($row)).'</label><label class="cover-choice"><input type="checkbox" class="link-cover" name="covers[]" value="'.h($id).'"'.(in_array($id,$links['covers'],true)?' checked':'').'> Предложить как обложку'.($row['cover']?' (замена существующей)':'').'</label></div>';
 }
 echo '</div><p class="link-count" aria-live="polite"></p></div>';
}
