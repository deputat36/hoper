<?php
declare(strict_types=1);
// A private release queue. The PHP web process never receives GitHub write credentials.
const RELEASE_STATES=['queued'=>'Ожидает проверки','checking'=>'Проверяется','review'=>'Готово к подтверждению','approved'=>'Подтверждено','submitting'=>'Создаётся черновик выпуска','draft'=>'Черновик PR создан','merged'=>'Объединено, проверяется сайт','live'=>'Фото доступно на сайте','failed'=>'Проверка не пройдена','attention'=>'Нужна проверка оператором','cancelled'=>'Отменено'];
const RELEASE_ACTIVE="'queued','checking','review','approved','submitting','draft','merged','attention'";
function release_enabled():bool{return getenv('PRIKHOPERYE_RELEASE_ENABLED')==='1';}
function release_migrate(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS release_jobs(id TEXT PRIMARY KEY,photo_id TEXT NOT NULL REFERENCES photos(id),inbox_id TEXT NOT NULL REFERENCES inbox(id),editor_id INTEGER NOT NULL REFERENCES editors(id),status TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,package_sha TEXT NOT NULL,base_sha TEXT NOT NULL,metadata_version INTEGER NOT NULL,links_version INTEGER NOT NULL,inbox_version INTEGER NOT NULL,generation TEXT NOT NULL,gallery_only INTEGER NOT NULL,checked_sha TEXT,tree_sha TEXT,summary TEXT NOT NULL DEFAULT '',pr_number INTEGER);
 CREATE UNIQUE INDEX IF NOT EXISTS release_one_active_inbox ON release_jobs(inbox_id) WHERE status IN (".RELEASE_ACTIVE.");
 CREATE TABLE IF NOT EXISTS release_audit(id INTEGER PRIMARY KEY,job_id TEXT NOT NULL REFERENCES release_jobs(id),created_at TEXT NOT NULL,status TEXT NOT NULL,actor TEXT NOT NULL);");
 // Database-level protection against a simultaneous editor changing the approved source.
 foreach(['inbox'=>'OLD.id','photo_editorial'=>'(SELECT inbox_id FROM photos WHERE id=NEW.photo_id)','photo_links_revision'=>'(SELECT inbox_id FROM photos WHERE id=NEW.photo_id)','photo_derivatives'=>'(SELECT inbox_id FROM photos WHERE id=NEW.photo_id)'] as $table=>$inbox){
  foreach($table==='inbox'?['UPDATE']:['INSERT','UPDATE'] as $event){
   $db->exec("CREATE TRIGGER IF NOT EXISTS release_lock_".$table.'_'.strtolower($event)." BEFORE ".$event." ON ".$table." WHEN EXISTS(SELECT 1 FROM release_jobs WHERE inbox_id=".$inbox." AND status IN (".RELEASE_ACTIVE.")) BEGIN SELECT RAISE(ABORT,'release locked'); END;");
  }
 }
}
function release_locked(PDO $db,string $inbox):bool{
 $q=$db->prepare("SELECT 1 FROM release_jobs WHERE inbox_id=? AND status IN (".RELEASE_ACTIVE.")");$q->execute([$inbox]);return (bool)$q->fetchColumn();
}
function release_assert_unlocked(PDO $db,string $inbox):void{
 if(release_locked($db,$inbox))throw new InvalidArgumentException('Материал участвует в выпуске. Сначала отмените выпуск или завершите проверку.');
}
function release_assert_photo_editable(PDO $db,array $p):void{
 release_assert_unlocked($db,$p['inbox_id']);
 $q=$db->prepare("SELECT 1 FROM release_jobs WHERE photo_id=? AND status='live'");$q->execute([$p['id']]);
 if($q->fetchColumn())throw new InvalidArgumentException('Снимок опубликован. Для изменения нужен отдельный выпуск правок.');
}
function release_latest(PDO $db,string $photo):?array{
 $q=$db->prepare('SELECT * FROM release_jobs WHERE photo_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1');$q->execute([$photo]);return $q->fetch()?:null;
}
function release_dir(string $dir):string{
 $p=$dir.'/release-queue';if(!is_dir($p)&&!mkdir($p,0700)&&!is_dir($p))throw new RuntimeException('Cannot create queue');
 if(is_link($p)||realpath($p)!==$p)throw new RuntimeException('Unsafe queue');return $p;
}
function release_enqueue(PDO $db,string $dir,int $editor,string $id,?array $catalog,string $sha,int $mv,int $lv,string $generation,bool $galleryOnly):string{
 $p=media_photo($db,$id);release_assert_photo_editable($db,$p);
 $last=release_latest($db,$id);if(($last['status']??'')==='live')throw new InvalidArgumentException('Фото уже опубликовано; повторное добавление запрещено.');
 $q=$db->prepare('SELECT version FROM inbox WHERE id=?');$q->execute([$p['inbox_id']]);$iv=(int)$q->fetchColumn();
 $links=photo_links($db,$id);if($links['covers']&&!$galleryOnly)throw new InvalidArgumentException('Подтвердите, что снимок добавляется только в галерею без изменения обложки.');
 $queue=release_dir($dir);$job=ident();$path=$queue.'/'.$job.'.zip';
 $temp=media_handoff($db,$dir,$id,$catalog,$sha,$mv,$lv,$generation);
 try{
  if(!rename($temp,$path)||!chmod($path,0600))throw new RuntimeException('Cannot store package');
  $hash=hash_file('sha256',$path);
  $db->beginTransaction();
  $p=media_photo($db,$id);$q=$db->prepare('SELECT version FROM inbox WHERE id=?');$q->execute([$p['inbox_id']]);
  if((int)$q->fetchColumn()!==$iv||$p['state']!=='accepted'||(int)media_get($db,$id)['version']!==$mv||photo_links($db,$id)['version']!==$lv||media_derivative($db,$id)['generation']!==$generation)throw new InvalidArgumentException('Материал изменился, повторите проверку.');
  release_assert_unlocked($db,$p['inbox_id']);
  $now=now_utc();$db->prepare('INSERT INTO release_jobs(id,photo_id,inbox_id,editor_id,status,created_at,updated_at,package_sha,base_sha,metadata_version,links_version,inbox_version,generation,gallery_only) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')->execute([$job,$id,$p['inbox_id'],$editor,'queued',$now,$now,$hash,$sha,$mv,$lv,$iv,$generation,$galleryOnly?1:0]);
  $db->prepare('INSERT INTO release_audit(job_id,created_at,status,actor) VALUES(?,?,?,?)')->execute([$job,$now,'queued','editor:'.$editor]);
  $db->commit();return $job;
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();@unlink($path);throw $e;}
 finally{if(is_file($temp))unlink($temp);}
}
function release_decide(PDO $db,string $job,int $editor,string $action):void{
 if(!in_array($action,['approve','cancel'],true)||!preg_match('/^[a-f0-9]{32}$/D',$job))throw new InvalidArgumentException('Некорректный выпуск.');
 $db->beginTransaction();
 try{
  $next=$action==='approve'?'approved':'cancelled';
  $allowed=$action==='approve'?"'review'":"'queued','review','approved'";
  $q=$db->prepare("UPDATE release_jobs SET status=?,updated_at=? WHERE id=? AND status IN (".$allowed.")");
  $now=now_utc();$q->execute([$next,$now,$job]);if($q->rowCount()!==1)throw new InvalidArgumentException('Состояние выпуска изменилось. Обновите страницу.');
  $db->prepare('INSERT INTO release_audit(job_id,created_at,status,actor) VALUES(?,?,?,?)')->execute([$job,$now,$next,'editor:'.$editor]);$db->commit();
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
