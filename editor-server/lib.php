<?php
declare(strict_types=1);
require_once __DIR__.'/storage.php';
// Server-only editor. The web server document root must be editor-server/public.
const MAX_FILE = 15 * 1024 * 1024;
const MAX_BATCH = 60 * 1024 * 1024;
const STATES = ['new'=>'Новое','needs-source'=>'Нужно подтверждение','accepted'=>'Принято','rejected'=>'Отклонено','published'=>'Опубликовано'];
const RIGHTS = ['unknown'=>'Уточнить','confirmed'=>'Разрешение получено (проверить)','denied'=>'Нет разрешения'];
function private_dir(): string {
    $configured = getenv('PRIKHOPERYE_EDITOR_DATA');
    $dir = realpath($configured ?: __DIR__.'/private');
    if ($dir === false || !is_dir($dir) || !is_writable($dir)) throw new RuntimeException('Private directory unavailable');
    $root = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
    if (PHP_SAPI !== 'cli' && (!$root || $dir === $root || str_starts_with($dir, $root.DIRECTORY_SEPARATOR))) throw new RuntimeException('Private directory inside document root');
    if (PHP_SAPI !== 'cli') {
        $app = realpath(__DIR__);
        if ($app === $root || str_starts_with($app, $root.DIRECTORY_SEPARATOR)) throw new RuntimeException('Application code inside document root');
    }
    for ($p=$dir; $p!==dirname($p); $p=dirname($p)) {
        if (file_exists($p.'/.git')) throw new RuntimeException('Private storage in Git checkout');
    }
    return $dir;
}
function db(string $dir): PDO {
    $db = new PDO('sqlite:'.$dir.'/editor.sqlite', null, null, [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
    $db->exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
    return $db;
}
function migrate(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS editors(id INTEGER PRIMARY KEY, login TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS editor_access(editor_id INTEGER PRIMARY KEY REFERENCES editors(id),role TEXT NOT NULL CHECK(role IN ('editor','intake')),nonce TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS login_attempts(bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, window_start INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, place_id TEXT NOT NULL, place_name TEXT NOT NULL, note TEXT NOT NULL, author TEXT NOT NULL, rights TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'new', version INTEGER NOT NULL DEFAULT 1, editor_id INTEGER NOT NULL REFERENCES editors(id));
CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY, inbox_id TEXT NOT NULL REFERENCES inbox(id), filename TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL, sha256 TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, inbox_id TEXT NOT NULL REFERENCES inbox(id), editor_id INTEGER NOT NULL REFERENCES editors(id), created_at TEXT NOT NULL, previous_state TEXT, new_state TEXT NOT NULL, note TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS inbox_state ON inbox(state, created_at);
CREATE INDEX IF NOT EXISTS photos_inbox ON photos(inbox_id);
CREATE INDEX IF NOT EXISTS photos_hash ON photos(sha256);");
    account_migrate($db);
    intake_migrate($db);
}
function account_migrate(PDO $db):void{
    $db->exec("CREATE TABLE IF NOT EXISTS editor_access(editor_id INTEGER PRIMARY KEY REFERENCES editors(id),role TEXT NOT NULL CHECK(role IN ('editor','intake')),nonce TEXT NOT NULL)");
    $db->exec("CREATE TABLE IF NOT EXISTS editor_managers(editor_id INTEGER PRIMARY KEY REFERENCES editors(id)); CREATE TABLE IF NOT EXISTS account_audit(id INTEGER PRIMARY KEY,actor_id INTEGER REFERENCES editors(id),target_id INTEGER NOT NULL REFERENCES editors(id),action TEXT NOT NULL,created_at TEXT NOT NULL)");
}
function account_stamp(array $u):string{return hash('sha256',$u['password_hash']."\0".$u['role']."\0".$u['nonce']."\0".(int)($u['manager']??0));}
function intake_migrate(PDO $db):void{
    $db->exec("CREATE TABLE IF NOT EXISTS intake_receipts(editor_id INTEGER NOT NULL REFERENCES editors(id),token TEXT NOT NULL,payload_sha TEXT NOT NULL,inbox_id TEXT NOT NULL REFERENCES inbox(id),created_at TEXT NOT NULL,PRIMARY KEY(editor_id,token))");
}
function intake_form_token():string{
    $token=$_POST['submission_token']??null;
    return ($_POST['action']??null)==='add'&&is_string($token)&&preg_match('/^[a-f0-9]{32}$/D',$token)?$token:ident();
}
function now_utc(): string {return gmdate('c');}
function ident(): string {return bin2hex(random_bytes(16));}
function h(mixed $v): string {return htmlspecialchars((string)$v, ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
function field(array $data,string $key,int $limit): string {
    $v=$data[$key]??'';
    if (!is_string($v) || strlen($v)>$limit || !preg_match('//u',$v)) throw new InvalidArgumentException('Проверьте длину и формат поля.');
    return trim($v);
}
function csrf(): string {return $_SESSION['csrf']??=bin2hex(random_bytes(32));}
function csrf_check(): void {
    if (!is_string($_POST['csrf']??null) || !hash_equals(csrf(),$_POST['csrf'])) throw new InvalidArgumentException('Сессия формы устарела. Обновите страницу.');
}
function actor(PDO $db): ?array {
    if (empty($_SESSION['editor_id']) || time()-(int)($_SESSION['last']??0)>3600 || time()-(int)($_SESSION['login_at']??0)>43200) return null;
    $q=$db->prepare("SELECT e.id,e.login,e.password_hash,COALESCE(a.role,'editor') role,COALESCE(a.nonce,'') nonce,CASE WHEN m.editor_id IS NOT NULL AND COALESCE(a.role,'editor')='editor' THEN 1 ELSE 0 END manager FROM editors e LEFT JOIN editor_access a ON a.editor_id=e.id LEFT JOIN editor_managers m ON m.editor_id=e.id WHERE e.id=? AND e.enabled=1");$q->execute([$_SESSION['editor_id']]);
    $u=$q->fetch();if (!$u||!is_string($_SESSION['credential_stamp']??null)||!hash_equals(account_stamp($u),$_SESSION['credential_stamp']))return null;unset($u['password_hash'],$u['nonce']);$_SESSION['last']=time();return $u;
}
// Rate limit per server-observed address and globally, never trust X-Forwarded-For.
function login_attempt(PDO $db,string $login,string $password,string $ip,?string &$stamp=null): ?int {
    $stamp=null;
    $now=time();$buckets=['ip:'.hash('sha256',$ip),'global'];
    $db->exec('BEGIN IMMEDIATE');
    try {
        $q=$db->prepare('SELECT attempts,window_start FROM login_attempts WHERE bucket=?');
        foreach($buckets as $i=>$b){
            $q->execute([$b]);$row=$q->fetch();
            if($row && $now-(int)$row['window_start']<900 && (int)$row['attempts']>=($i===0?8:80)){
                $db->exec('COMMIT');return null;
            }
        }
        foreach($buckets as $b){
            $s=$db->prepare('INSERT INTO login_attempts(bucket,attempts,window_start) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN window_start<=? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<=? THEN excluded.window_start ELSE window_start END');
            $s->execute([$b,$now,$now-900,$now-900]);
        }
        $db->prepare('DELETE FROM login_attempts WHERE window_start<?')->execute([$now-86400]);
        $db->exec('COMMIT');
    }catch(Throwable $e){$db->exec('ROLLBACK');throw $e;}
    $q=$db->prepare("SELECT e.id,e.password_hash,COALESCE(a.role,'editor') role,COALESCE(a.nonce,'') nonce,CASE WHEN m.editor_id IS NOT NULL AND COALESCE(a.role,'editor')='editor' THEN 1 ELSE 0 END manager FROM editors e LEFT JOIN editor_access a ON a.editor_id=e.id LEFT JOIN editor_managers m ON m.editor_id=e.id WHERE e.login=? AND e.enabled=1");$q->execute([$login]);$u=$q->fetch();
    $hash=$u['password_hash']??'$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.';
    $valid=password_verify($password,$hash);
    if(!$u||!$valid)return null;
    $db->prepare('DELETE FROM login_attempts WHERE bucket=?')->execute([$buckets[0]]);
    $stamp=account_stamp($u);return (int)$u['id'];
}
function photo_meta(string $path): array {
    $bytes=filesize($path);
    if (!$bytes||$bytes>MAX_FILE)throw new InvalidArgumentException('Размер фото: от 1 байта до 15 МБ.');
    $mime=(new finfo(FILEINFO_MIME_TYPE))->file($path);
    $size=@getimagesize($path);
    $types=['image/jpeg','image/png','image/webp'];
    if (!in_array($mime,$types,true)||!$size||($size['mime']??'')!==$mime||$size[0]<1||$size[1]<1||$size[0]*$size[1]>50_000_000) throw new InvalidArgumentException('Допустимы настоящие JPEG, PNG и WebP до 50 мегапикселей.');
    return ['bytes'=>$bytes,'mime'=>$mime,'width'=>$size[0],'height'=>$size[1],'sha256'=>hash_file('sha256',$path)];
}
function collect_uploads(array $files): array {
    if(!isset($files['error']))return [];
    // PHP may silently truncate arrays at max_file_uploads; reserve one sentinel slot.
    if((int)ini_get('max_file_uploads')<11)throw new InvalidArgumentException('Для надёжной загрузки фото настройте max_file_uploads не менее 11.');
    foreach(['error','tmp_name','name'] as $k)if(!isset($files[$k])||!is_array($files[$k]))throw new InvalidArgumentException('Некорректная загрузка.');
    $rows=[];$total=0;
    foreach($files['error'] as $i=>$err){
        if($err===UPLOAD_ERR_NO_FILE)continue;
        if($err!==UPLOAD_ERR_OK||!is_string($files['tmp_name'][$i]??null)||!is_uploaded_file($files['tmp_name'][$i]))throw new InvalidArgumentException('Не удалось принять один из файлов. Попробуйте меньшую партию.');
        $tmp=$files['tmp_name'][$i];$m=photo_meta($tmp);$total+=$m['bytes'];
        if(count($rows)>=10||$total>MAX_BATCH)throw new InvalidArgumentException('До 10 фото и 60 МБ за один приём.');
        $filename=field(['filename'=>$files['name'][$i]??''],'filename',1024);
        $filename=preg_replace('/[[:cntrl:]\/\\\\]/u','_', $filename)?:'photo';
        $rows[]=['tmp'=>$tmp,'filename'=>$filename]+$m;
    }
    return $rows;
}
function add_inbox(PDO $db,string $dir,int $editor,array $data,array $photos,string $token=''): string {
    $place=field($data,'place_id',160);$name=field($data,'place_name',1000);$note=field($data,'note',40000);$author=field($data,'author',1000);$rights=field($data,'rights',30);
    if($place!==''&&!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',$place))throw new InvalidArgumentException('Некорректный ID места.');
    if(!isset(RIGHTS[$rights])||($note===''&&!$photos))throw new InvalidArgumentException('Добавьте текст или фотографии и укажите статус разрешения.');
    if($token!==''&&!preg_match('/^[a-f0-9]{32}$/D',$token))throw new InvalidArgumentException('Форма отправки устарела. Обновите страницу.');
    $fingerprint=hash('sha256',json_encode([$place,$name,$note,$author,$rights,array_map(fn($p)=>[$p['sha256'],$p['filename'],$p['bytes']],$photos)],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));
    $id=ident();$now=now_utc();$moved=[];
    // Serialize receipt lookup and insertion with all original-file writes.
    $db->exec('BEGIN IMMEDIATE');
    try{
        if($token!==''){
            $q=$db->prepare('SELECT payload_sha,inbox_id FROM intake_receipts WHERE editor_id=? AND token=?');
            $q->execute([$editor,$token]);$receipt=$q->fetch();
            if($receipt){
                if(!hash_equals($receipt['payload_sha'],$fingerprint))throw new InvalidArgumentException('По этой форме материал уже принят, но содержимое изменилось. Для новой отправки откройте новую форму.');
                $db->exec('COMMIT');return $receipt['inbox_id'];
            }
        }
        storage_guard($dir,array_sum(array_column($photos,'bytes')));
        $q=$db->prepare('INSERT INTO inbox(id,created_at,updated_at,place_id,place_name,note,author,rights,editor_id) VALUES(?,?,?,?,?,?,?,?,?)');$q->execute([$id,$now,$now,$place,$name,$note,$author,$rights,$editor]);
        $q=$db->prepare('INSERT INTO photos(id,inbox_id,filename,mime,bytes,sha256,width,height) VALUES(?,?,?,?,?,?,?,?)');
        foreach($photos as $p){
            $pid=ident();$dest=$dir.'/photos/'.$pid;
            if(!move_uploaded_file($p['tmp'],$dest))throw new RuntimeException('Upload move failed');
            $moved[]=$dest;if(!chmod($dest,0600))throw new RuntimeException('Upload permission failed');
            $q->execute([$pid,$id,$p['filename'],$p['mime'],$p['bytes'],$p['sha256'],$p['width'],$p['height']]);
        }
        $db->prepare('INSERT INTO audit(inbox_id,editor_id,created_at,previous_state,new_state,note) VALUES(?,?,?,NULL,?,?)')->execute([$id,$editor,$now,'new','Материалы приняты']);
        if($token!=='')$db->prepare('INSERT INTO intake_receipts(editor_id,token,payload_sha,inbox_id,created_at) VALUES(?,?,?,?,?)')->execute([$editor,$token,$fingerprint,$id,$now]);
        $db->exec('COMMIT');return $id;
    }catch(Throwable $e){$db->exec('ROLLBACK');foreach($moved as $f)@unlink($f);throw $e;}
}
function change_state(PDO $db,int $editor,string $id,int $version,string $state,string $note): void {
    if(!isset(STATES[$state])||$state==='published')throw new InvalidArgumentException('Публикация пока выполняется через проверенный выпуск.');
    $db->beginTransaction();
    try{
        $q=$db->prepare('SELECT state,version FROM inbox WHERE id=?');$q->execute([$id]);$old=$q->fetch();
        if(!$old||$old['state']==='published'||(int)$old['version']!==$version)throw new InvalidArgumentException('Запись уже изменилась. Обновите страницу.');
        $now=now_utc();
        $q=$db->prepare('UPDATE inbox SET state=?,updated_at=?,version=version+1 WHERE id=? AND version=?');$q->execute([$state,$now,$id,$version]);
        if($q->rowCount()!==1)throw new InvalidArgumentException('Конфликт изменения.');
        $db->prepare('INSERT INTO audit(inbox_id,editor_id,created_at,previous_state,new_state,note) VALUES(?,?,?,?,?,?)')->execute([$id,$editor,$now,$old['state'],$state,$note]);
        $db->commit();
    }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}

function edit_inbox(PDO $db,int $editor,string $id,int $version,array $data):void{
 $place=field($data,'place_id',160);$name=field($data,'place_name',1000);$note=field($data,'note',40000);$author=field($data,'author',1000);$rights=field($data,'rights',30);
 if(($place!==''&&!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',$place))||!isset(RIGHTS[$rights]))throw new InvalidArgumentException('Проверьте место и права.');
 $db->beginTransaction();
 try{
  $q=$db->prepare('SELECT * FROM inbox WHERE id=?');$q->execute([$id]);$old=$q->fetch();
  if(!$old||$old['state']==='published'||(int)$old['version']!==$version)throw new InvalidArgumentException('Запись изменилась. Обновите страницу.');
  if($note===''){$q=$db->prepare('SELECT COUNT(*) FROM photos WHERE inbox_id=?');$q->execute([$id]);if(!(int)$q->fetchColumn())throw new InvalidArgumentException('Нельзя оставить пустой материал.');}
  $now=now_utc();$state='needs-source';
  $q=$db->prepare('UPDATE inbox SET place_id=?,place_name=?,note=?,author=?,rights=?,state=?,updated_at=?,version=version+1 WHERE id=? AND version=?');
  $q->execute([$place,$name,$note,$author,$rights,$state,$now,$id,$version]);if($q->rowCount()!==1)throw new InvalidArgumentException('Конфликт изменения.');
  $before=array_intersect_key($old,array_flip(['place_id','place_name','note','author','rights']));
  $db->prepare('INSERT INTO audit(inbox_id,editor_id,created_at,previous_state,new_state,note) VALUES(?,?,?,?,?,?)')->execute([$id,$editor,$now,$old['state'],$state,'Исправлены сведения. Предыдущие значения: '.json_encode($before,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR)]);
  $db->commit();
 }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
}
