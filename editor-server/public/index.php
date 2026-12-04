<?php
declare(strict_types=1);
require dirname(__DIR__).'/lib.php';
require dirname(__DIR__).'/media.php';
require dirname(__DIR__).'/catalog.php';
require dirname(__DIR__).'/links.php';
require dirname(__DIR__).'/handoff.php';
require dirname(__DIR__).'/release.php';
require dirname(__DIR__).'/place-editor.php';
require dirname(__DIR__).'/provider-editor.php';
require dirname(__DIR__).'/plan-editor.php';
require dirname(__DIR__).'/heritage-editor.php';
require dirname(__DIR__).'/video-editor.php';
require dirname(__DIR__).'/comparison-editor.php';
require dirname(__DIR__).'/assistant.php';
require dirname(__DIR__).'/quality.php';
require dirname(__DIR__).'/server-health.php';
require dirname(__DIR__).'/workspace.php';
require dirname(__DIR__).'/tasks.php';
require dirname(__DIR__).'/partners.php';
require dirname(__DIR__).'/staff.php';
require dirname(__DIR__).'/assignments.php';
require dirname(__DIR__).'/publication.php';
require dirname(__DIR__).'/service-mode.php';
ini_set('display_errors','0');
umask(0077);
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
// Reject implicit PHP-server fallback routing; only the declared entry point is public.
$requestPath=parse_url($_SERVER['REQUEST_URI']??'/',PHP_URL_PATH);
if(!in_array($requestPath,['/','/index.php'],true)){http_response_code(404);exit;}
if (!in_array(strtolower((string)($_SERVER['HTTPS']??'')),['on','1'],true)) {
    http_response_code(403);exit('Для работы редакции требуется HTTPS.');
}
try{
    $dir=private_dir();$serviceGuard=service_guard($dir);
    if(!$serviceGuard){http_response_code(503);header('Retry-After: 120');exit('Редакционный кабинет временно закрыт на обслуживание. Не отправляйте материалы повторно до открытия.');}
    $db=db($dir);
    if(!is_dir($dir.'/sessions')||!is_dir($dir.'/photos')||!is_file($dir.'/editor.sqlite'))throw new RuntimeException('Run CLI setup');
    account_migrate($db);intake_migrate($db);media_migrate($db);links_migrate($db);release_migrate($db);place_migrate($db);provider_migrate($db);plan_migrate($db);heritage_migrate($db);video_migrate($db);comparison_migrate($db);assist_migrate($db);task_migrate($db);assignment_migrate($db);partner_migrate($db);
    ini_set('session.save_path',$dir.'/sessions');ini_set('session.use_strict_mode','1');ini_set('session.use_only_cookies','1');
    session_name('PrikhoperyeEditor');
    session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
    session_start();
    $user=actor($db);$error='';$flash=$_SESSION['flash']??'';unset($_SESSION['flash']);
    $catalog=$user?catalog_read($dir):null;
    $method=$_SERVER['REQUEST_METHOD']??'GET';
    $return='./';
    // Intake is a separate least-privilege surface. Deny by default before dispatch.
    $intakeOnly=$user&&$user['role']==='intake';
    if($intakeOnly&&($_GET!==[]||!in_array($method,['GET','POST'],true)||($method==='POST'&&!in_array($_POST['action']??null,['add','logout'],true)))){
        http_response_code(403);exit('Недостаточно прав для этого действия.');
    }
    if((isset($_GET['staff'])||($method==='POST'&&is_string($_POST['action']??null)&&str_starts_with($_POST['action'],'staff-')))&&!staff_manager($user)){http_response_code(403);exit('Недостаточно прав.');}
    if($method==='POST'){
        try{
            if(!$_POST&&!$_FILES&&(int)($_SERVER['CONTENT_LENGTH']??0)>0)throw new InvalidArgumentException('Не удалось принять форму: возможно, превышен допустимый объём загрузки. Сократите партию и повторите.');
            csrf_check();$action=field($_POST,'action',40);
            if($action==='login'&&!$user){
                $login=field($_POST,'login',120);$password=$_POST['password']??'';
                if(!is_string($password)||strlen($password)>1024)throw new InvalidArgumentException('Вход не выполнен.');
                $stamp=null;$id=login_attempt($db,$login,$password,$_SERVER['REMOTE_ADDR']??'unknown',$stamp);
                if(!$id)throw new InvalidArgumentException('Вход не выполнен. Проверьте данные или повторите позже.');
                session_regenerate_id(true);$_SESSION=['editor_id'=>$id,'credential_stamp'=>$stamp,'login_at'=>time(),'last'=>time(),'csrf'=>bin2hex(random_bytes(32))];
            }elseif($user){
                if($action==='logout'){$_SESSION=[];session_destroy();}
                elseif(in_array($action,['staff-create','staff-role','staff-disable','staff-enable','staff-revoke','staff-reset'],true)){
                    $return='?staff=1';
                    staff_mutate($db,$user,$action,$_POST,$_SERVER['REMOTE_ADDR']??'unknown');
                    $_SESSION['flash']='Доступ сотрудника обновлён.';
                }elseif($action==='partner-new'){
                    $return='?partners=1';$pid=partner_new($db,(int)$user['id'],$_POST);$return='?partners=1&partner='.$pid;$_SESSION['flash']='Карточка создана.';
                }elseif(in_array($action,['partner-save','partner-interaction','partner-link','partner-unlink','partner-task-new','partner-task-link','partner-task-unlink'],true)){
                    $pid=field($_POST,'partner',32);$return='?partners=1&partner='.$pid;
                    $v=filter_var($_POST['version']??null,FILTER_VALIDATE_INT);
                    if(!$v||$v<1)throw new InvalidArgumentException('Некорректная версия.');
                    if($action==='partner-task-new'){partner_task_new($db,(int)$user['id'],$pid,$v,$catalog,$_POST);}
                    else partner_save($db,(int)$user['id'],$pid,$v,$catalog,$action,$_POST);
                    $_SESSION['flash']='Изменения сохранены.';
                }elseif($action==='task-new'){
                    $return='?tasks=1';$tid=task_new($db,(int)$user['id'],$catalog,$_POST);$return='?tasks=1&task='.$tid;$_SESSION['flash']='Задание открыто.';
                }elseif(in_array($action,['task-assign','task-ack'],true)){
                    $tid=field($_POST,'task',32);$return='?tasks=1&task='.$tid;
                    $v=filter_var($_POST['version']??null,FILTER_VALIDATE_INT);
                    if(!$v||$v<1)throw new InvalidArgumentException('Некорректная версия.');
                    if($action==='task-assign'){
                        if(!staff_manager($user)){http_response_code(403);exit;}
                        $assignee=filter_var($_POST['assignee']??null,FILTER_VALIDATE_INT);
                        if($assignee===false||$assignee===null||$assignee<0)throw new InvalidArgumentException('Выберите исполнителя.');
                        assignment_set($db,$user,$tid,$v,$assignee);
                    }else assignment_ack($db,(int)$user['id'],$tid,$v);
                    $_SESSION['flash']='Назначение обновлено.';
                }elseif($action==='task-save'){
                    $tid=field($_POST,'task',32);$return='?tasks=1&task='.$tid;
                    $v=filter_var($_POST['version']??null,FILTER_VALIDATE_INT);
                    if(!$v||$v<1)throw new InvalidArgumentException('Некорректная версия.');
                    task_save($db,(int)$user['id'],$tid,$v,$_POST);$_SESSION['flash']='Задание сохранено.';
                }elseif($action==='quality-export'){
                    $return='?quality=1';
                    if(!$catalog||field($_POST,'catalog_sha',40)!==$catalog['sha'])throw new InvalidArgumentException('Каталог изменился. Обновите список заданий.');
                    $limit=filter_var($_POST['limit']??null,FILTER_VALIDATE_INT);
                    if(!in_array($limit,[10,30,50],true))throw new InvalidArgumentException('Выберите размер пакета.');
                    $today=gmdate('Y-m-d');$rows=quality_filter(quality_rows($catalog,$today),field($_POST,'q',400),field($_POST,'category',30),field($_POST,'kind',30),field($_POST,'region',100));
                    $kind=field($_POST,'kind',30);
                    if($kind!=='')foreach($rows as &$row)$row['issues']=array_values(array_filter($row['issues'],fn($i)=>$i['kind']===$kind));unset($row);
                    $json=json_encode(quality_export($catalog,array_slice($rows,0,$limit),$today),JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT);
                    session_write_close();header('Content-Type: application/json; charset=utf-8');header('Content-Disposition: attachment; filename=quality-research-'.$today.'.json');echo $json;exit;
                }elseif(in_array($action,['assist-store','assist-import','assist-apply'],true)){
                    $id=field($_POST,'draft',32);$draft=place_draft($db,$id);$return='?assistant=1&draft='.$id;
                    $dv=filter_var($_POST['draft_version']??null,FILTER_VALIDATE_INT);$rv=filter_var($_POST['review_version']??null,FILTER_VALIDATE_INT);
                    if(!$dv||$rv===false||$rv===null||$rv<0)throw new InvalidArgumentException('Некорректная версия.');
                    if($action==='assist-store')assist_store($db,(int)$user['id'],$id,$dv,$rv,$catalog,field($_POST,'excerpt',64000));
                    elseif($action==='assist-import')assist_import($db,(int)$user['id'],$id,$dv,$rv,$catalog,field($_POST,'response',131072));
                    else{
                        $i=filter_var($_POST['index']??null,FILTER_VALIDATE_INT);
                        if($i===false||$i===null||$i<0)throw new InvalidArgumentException('Выберите предложение.');
                        assist_apply($db,(int)$user['id'],$id,$dv,$rv,$catalog,$i);
                    }
                    $_SESSION['flash']='Предложения сохранены. Факты требуют проверки.';
                }elseif($action==='comparison-new'){
                    $return='?compare=1';$id=comparison_new($db,(int)$user['id'],$catalog,$_POST);$return='?compare=1&draft='.$id;$_SESSION['flash']='Черновик создан.';
                }elseif(in_array($action,['comparison-save','comparison-export'],true)){
                    $id=field($_POST,'draft',32);$draft=comparison_get($db,$id);$return='?compare=1&draft='.$id;
                    $v=filter_var($_POST['version']??null,FILTER_VALIDATE_INT);
                    if(!$v||(int)$draft['version']!==$v)throw new InvalidArgumentException('Черновик изменился.');
                    if($action==='comparison-export'){
                        if(($_POST['public_confirm']??'')!=='1')throw new InvalidArgumentException('Подтвердите публичность сведений.');
                        $patch=comparison_patch($db,$draft,$catalog);$json=json_encode($patch,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT);
                        session_write_close();header('Content-Type: application/json; charset=utf-8');header('Content-Disposition: attachment; filename=comparison-review-'.$id.'.json');echo $json;exit;
                    }
                    comparison_save($db,(int)$user['id'],$id,$v,$catalog,$_POST);$_SESSION['flash']='Черновик сохранён.';
                }elseif($action==='video-new'){
                    $return='?videos=1';$id=video_new($db,(int)$user['id'],$catalog,$_POST);$return='?videos=1&draft='.$id;$_SESSION['flash']='Черновик создан.';
                }elseif(in_array($action,['video-save','video-export'],true)){
                    $id=field($_POST,'draft',32);$draft=video_get($db,$id);$return='?videos=1&draft='.$id;
                    $v=filter_var($_POST['version']??null,FILTER_VALIDATE_INT);
                    if(!$v||(int)$draft['version']!==$v)throw new InvalidArgumentException('Черновик изменился.');
                    if($action==='video-export'){
                        if(($_POST['public_confirm']??'')!=='1')throw new InvalidArgumentException('Подтвердите публичность сведений.');
                        $patch=video_patch($draft,$catalog);$json=json_encode($patch,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT);
                        session_write_close();header('Content-Type: application/json; charset=utf-8');header('Content-Disposition: attachment; filename=video-release-'.$id.'.json');echo $json;exit;
                    }
                    video_save($db,(int)$user['id'],$id,$v,$_POST);$_SESSION['flash']='Черновик сохранён.';
                }elseif($action==='heritage-new'){
                    $return='?heritage=1';$id=heritage_new($db,(int)$user['id'],$catalog,$_POST);$return='?heritage=1&draft='.$id;$_SESSION['flash']='Черновик создан.';
                }elseif(in_array($action,['heritage-header','heritage-link','heritage-section','heritage-remove','heritage-move-up','heritage-move-down','heritage-confirm','heritage-export'],true)){
                    $id=field($_POST,'draft',32);$draft=heritage_get($db,$id);$return='?heritage=1&draft='.$id;
                    $v=filter_var($_POST['version']??null,FILTER_VALIDATE_INT);
                    if(!$v||(int)$draft['version']!==$v)throw new InvalidArgumentException('Черновик изменился.');
                    if($action==='heritage-export'){
                        if(($_POST['public_confirm']??'')!=='1')throw new InvalidArgumentException('Подтвердите публичность сведений.');
                        $patch=heritage_patch($draft,$catalog);$json=json_encode($patch,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT);
                        session_write_close();header('Content-Type: application/json; charset=utf-8');header('Content-Disposition: attachment; filename=heritage-release-'.$id.'.json');echo $json;exit;
                    }
                    if($action==='heritage-confirm'&&($_POST['confirmed']??'')==='1')heritage_patch($draft,$catalog,false);
                    heritage_mutate($db,(int)$user['id'],$id,$v,$action,$_POST);$_SESSION['flash']='Черновик сохранён.';
                }elseif($action==='plan-new'){
                    $return='?plans=1';$id=plan_new($db,(int)$user['id'],$catalog,$_POST);$return='?plans=1&draft='.$id;$_SESSION['flash']='Черновик создан.';
                }elseif(in_array($action,['plan-save','plan-export'],true)){
                    $id=field($_POST,'draft',32);$draft=plan_get($db,$id);$return='?plans=1&draft='.$id;
                    $v=filter_var($_POST['version']??null,FILTER_VALIDATE_INT);
                    if(!$v||(int)$draft['version']!==$v)throw new InvalidArgumentException('Черновик изменился.');
                    if($action==='plan-export'){
                        if(($_POST['public_confirm']??'')!=='1')throw new InvalidArgumentException('Подтвердите проверку публичных данных.');
                        $patch=plan_patch($draft,$catalog);
                        session_write_close();header('Content-Type: application/json; charset=utf-8');header('Content-Disposition: attachment; filename=plan-release-'.$id.'.json');echo json_encode($patch,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT);exit;
                    }
                    plan_save($db,(int)$user['id'],$id,$v,$_POST,$catalog);$_SESSION['flash']='Черновик сохранён.';
                }elseif($action==='provider-new'){
                    $return='?providers=1';$id=provider_new($db,(int)$user['id'],$catalog,$_POST);$return='?providers=1&draft='.$id;$_SESSION['flash']='Черновик создан.';
                }elseif(in_array($action,['provider-save','provider-export'],true)){
                    $id=field($_POST,'draft',32);$draft=provider_get($db,$id);$return='?providers=1&draft='.$id;
                    $v=filter_var($_POST['version']??null,FILTER_VALIDATE_INT);
                    if(!$v||(int)$draft['version']!==$v)throw new InvalidArgumentException('Черновик изменился. Обновите страницу.');
                    if($action==='provider-export'){
                        if(($_POST['public_confirm']??'')!=='1')throw new InvalidArgumentException('Подтвердите проверку публичных данных.');
                        $patch=provider_patch($draft,$catalog);
                        session_write_close();header('Content-Type: application/json; charset=utf-8');header('Content-Disposition: attachment; filename=provider-release-'.$id.'.json');echo json_encode($patch,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT);exit;
                    }
                    provider_save($db,(int)$user['id'],$id,$v,$_POST);$_SESSION['flash']='Черновик сохранён.';
                }elseif($action==='place-new'){
                    $return='?places=1';$id=place_draft_new($db,(int)$user['id'],$catalog,$_POST);$return='?places=1&draft='.$id;$_SESSION['flash']='Черновик создан.';
                }elseif(in_array($action,['place-header','place-fact','place-remove','place-rebase','place-export','place-link','place-unlink','place-archive','place-restore'],true)){
                    $id=field($_POST,'draft',32);$draft=place_draft($db,$id);$return='?places=1&draft='.$id;
                    $v=filter_var($_POST['version']??null,FILTER_VALIDATE_INT);
                    if(!$v||(int)$draft['version']!==$v)throw new InvalidArgumentException('Черновик изменился. Обновите страницу.');
                    if($action==='place-export'){
                        if(($_POST['public_confirm']??'')!=='1')throw new InvalidArgumentException('Подтвердите проверку публичных данных.');
                        $patch=place_patch($draft,$catalog);
                        $json=json_encode($patch,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT);
                        session_write_close();header('Content-Type: application/json; charset=utf-8');header('Content-Disposition: attachment; filename=place-release-'.$id.'.json');echo $json;exit;
                    }
                    place_mutate($db,(int)$user['id'],$id,$v,$action,$_POST,$catalog);
                    $_SESSION['flash']='Черновик сохранён.';
                }elseif($action==='catalog-refresh'){
                    try{catalog_refresh($dir);$_SESSION['flash']='Каталог обновлён.';}catch(Throwable $e){error_log('Catalog refresh: '.$e->getMessage());throw new InvalidArgumentException('Не удалось обновить каталог. Прежняя версия сохранена.');}
                }elseif($action==='add'){
                    $token=field($_POST,'submission_token',32);
                    if(!preg_match('/^[a-f0-9]{32}$/D',$token))throw new InvalidArgumentException('Форма отправки устарела. Обновите страницу.');
                    $photos=collect_uploads($_FILES['photos']??[]);
                    $receipt=add_inbox($db,$dir,(int)$user['id'],catalog_input($catalog,$_POST),$photos,$token);
                    $_SESSION['flash']='Материалы сохранены на сервере. Номер приёма: '.$receipt.'.';
                }elseif($action==='state'){
                    $id=field($_POST,'id',32);$version=filter_var($_POST['version']??null,FILTER_VALIDATE_INT);
                    if(!preg_match('/^[a-f0-9]{32}$/D',$id)||!$version)throw new InvalidArgumentException('Некорректная запись.');
                    release_assert_unlocked($db,$id);
                    change_state($db,(int)$user['id'],$id,$version,field($_POST,'state',30),field($_POST,'decision',8000));
                    $_SESSION['flash']='Решение записано в историю.';
                }elseif($action==='edit-intake'){
                    $id=field($_POST,'id',32);$version=filter_var($_POST['version']??null,FILTER_VALIDATE_INT);
                    if(!preg_match('/^[a-f0-9]{32}$/D',$id)||!$version)throw new InvalidArgumentException('Некорректная запись.');
                    $q=$db->prepare('SELECT place_id FROM inbox WHERE id=?');$q->execute([$id]);$previous=$q->fetchColumn();
                    release_assert_unlocked($db,$id);
                    edit_inbox($db,(int)$user['id'],$id,$version,catalog_input($catalog,$_POST,is_string($previous)?$previous:''));$_SESSION['flash']='Сведения изменены; запись возвращена на проверку.';
                }elseif(in_array($action,['release-approve','release-cancel'],true)){
                    $id=field($_POST,'id',32);media_photo($db,$id);$return='?media='.$id;
                    $job=release_latest($db,$id);if(!$job||$job['id']!==field($_POST,'job',32))throw new InvalidArgumentException('Выпуск изменился.');
                    release_decide($db,$job['id'],(int)$user['id'],$action==='release-approve'?'approve':'cancel');$_SESSION['flash']='Решение по выпуску сохранено.';
                }elseif(in_array($action,['links-save','media-handoff','release-enqueue'],true)){
                    $id=field($_POST,'id',32);$photo=media_photo($db,$id);$return='?media='.$id;
                    $v=filter_var($_POST['links_version']??null,FILTER_VALIDATE_INT);
                    if($v===false||$v===null||$v<0)throw new InvalidArgumentException('Некорректная версия связей.');
                    if($action==='links-save'){
                        release_assert_photo_editable($db,$photo);
                        links_save($db,$id,(int)$user['id'],$v,$catalog,$_POST);$_SESSION['flash']='Связи сохранены. Проверьте материал перед выпуском.';
                    }else{
                        $mv=filter_var($_POST['metadata_version']??null,FILTER_VALIDATE_INT);
                        if($mv===false||$mv===null||$mv<1)throw new InvalidArgumentException('Некорректная версия сведений.');
                        if($action==='release-enqueue'){
                            if(!release_enabled())throw new InvalidArgumentException('Автоматический выпуск пока не подключён. Скачайте пакет вручную.');
                            if(($_POST['public_confirm']??'')!=='1')throw new InvalidArgumentException('Подтвердите проверку публичных сведений.');
                            release_enqueue($db,$dir,(int)$user['id'],$id,$catalog,field($_POST,'catalog_sha',40),$mv,$v,field($_POST,'generation',32),($_POST['gallery_only']??'')==='1');
                            $_SESSION['flash']='Выпуск добавлен в очередь проверки. На сайте ничего не изменилось.';
                        }else{
                            if(($_POST['public_confirm']??'')!=='1')throw new InvalidArgumentException('Подтвердите проверку публичных сведений.');
                            $temp=media_handoff($db,$dir,$id,$catalog,field($_POST,'catalog_sha',40),$mv,$v,field($_POST,'generation',32));
                            session_write_close();
                            try{header('Content-Type: application/zip');header('Content-Disposition: attachment; filename=photo-release-'.$id.'.zip');header('Content-Length: '.filesize($temp));readfile($temp);}finally{@unlink($temp);}exit;
                        }
                    }
                }elseif(in_array($action,['media-save','media-prepare'],true)){
                    $id=field($_POST,'id',32);$p=media_photo($db,$id);
                    $return='?media='.$id;
                    release_assert_photo_editable($db,$p);
                    if($p['state']==='published')throw new InvalidArgumentException('Снимок опубликован.');
                    if($action==='media-save'){
                        $v=filter_var($_POST['version']??null,FILTER_VALIDATE_INT);if($v===false||$v===null||$v<0)throw new InvalidArgumentException('Некорректная версия.');
                        media_save($db,$id,(int)$user['id'],$v,$_POST);$_SESSION['flash']='Сведения о снимке сохранены.';
                    }else{media_prepare($db,$dir,$id,(int)$user['id']);$_SESSION['flash']='WebP и миниатюра подготовлены. Оригинал сохранён.';}
                }else{throw new InvalidArgumentException('Неизвестное действие.');}
            }else{throw new InvalidArgumentException('Необходимо войти.');}
            header('Location: '.$return,true,303);exit;
        }catch(InvalidArgumentException $e){http_response_code(400);$error=$e->getMessage();}
    }elseif($method!=='GET'){http_response_code(405);exit;}
    if($intakeOnly){
        require dirname(__DIR__).'/intake-view.php';exit;
    }
    if(isset($_GET['derivative'])){
        if(!$user){http_response_code(403);exit;}
        try{$id=field($_GET,'derivative',32);$path=media_file($db,$dir,$id,($_GET['size']??'')!=='full');}catch(InvalidArgumentException $e){http_response_code(404);exit;}
        if(!$path){http_response_code(404);exit;}
        session_write_close();header('Content-Type: image/webp');header('Content-Length: '.filesize($path));readfile($path);exit;
    }
    if($method==='POST'&&$error!==''&&str_starts_with($return,'?media='))$_GET['media']=substr($return,7);
    if($method==='POST'&&$error!==''&&str_starts_with($return,'?places=1')){
        parse_str(substr($return,1),$target);$_GET=array_replace($_GET,$target);
    }
    if($method==='POST'&&$error!==''&&str_starts_with($return,'?providers=1')){
        parse_str(substr($return,1),$target);$_GET=array_replace($_GET,$target);
    }
    if($method==='POST'&&$error!==''&&str_starts_with($return,'?plans=1')){
        parse_str(substr($return,1),$target);$_GET=array_replace($_GET,$target);
    }
    if($method==='POST'&&$error!==''&&str_starts_with($return,'?heritage=1')){
        parse_str(substr($return,1),$target);$_GET=array_replace($_GET,$target);
    }
    if($method==='POST'&&$error!==''&&str_starts_with($return,'?videos=1')){
        parse_str(substr($return,1),$target);$_GET=array_replace($_GET,$target);
    }
    if($method==='POST'&&$error!==''&&str_starts_with($return,'?compare=1')){
        parse_str(substr($return,1),$target);$_GET=array_replace($_GET,$target);
    }
    if($method==='POST'&&$error!==''&&str_starts_with($return,'?assistant=1')){
        parse_str(substr($return,1),$target);$_GET=array_replace($_GET,$target);
    }
    if($method==='POST'&&$error!==''&&$return==='?quality=1')$_GET['quality']='1';
    if($method==='POST'&&$error!==''&&str_starts_with($return,'?tasks=1')){
        parse_str(substr($return,1),$target);$_GET=array_replace($_GET,$target);
    }
    if($method==='POST'&&$error!==''&&str_starts_with($return,'?partners=1')){
        parse_str(substr($return,1),$target);$_GET=array_replace($_GET,$target);
    }
    if($method==='POST'&&$error!==''&&$return==='?staff=1')$_GET['staff']='1';
    if(isset($_GET['publish'])){
        if(!$user){http_response_code(403);exit;}
        require dirname(__DIR__).'/publication-view.php';exit;
    }
    if(isset($_GET['staff'])){
        if(!staff_manager($user)){http_response_code(403);exit;}
        require dirname(__DIR__).'/staff-view.php';exit;
    }
    if(isset($_GET['partners'])){
        if(!$user){http_response_code(403);exit;}
        require dirname(__DIR__).'/partners-view.php';exit;
    }
    if(isset($_GET['tasks'])){
        if(!$user){http_response_code(403);exit;}
        require dirname(__DIR__).'/tasks-view.php';exit;
    }
    if(isset($_GET['work'])){
        if(!$user){http_response_code(403);exit;}
        require dirname(__DIR__).'/workspace-view.php';exit;
    }
    if(isset($_GET['health'])){
        if(!$user){http_response_code(403);exit;}
        require dirname(__DIR__).'/server-health-view.php';exit;
    }
    if(isset($_GET['quality'])){
        if(!$user){http_response_code(403);exit;}
        require dirname(__DIR__).'/quality-view.php';exit;
    }
    if(isset($_GET['assistant'])){
        if(!$user){http_response_code(403);exit;}
        require dirname(__DIR__).'/assistant-view.php';exit;
    }
    if(isset($_GET['compare'])){
        if(!$user){http_response_code(403);exit;}
        require dirname(__DIR__).'/comparison-view.php';exit;
    }
    if(isset($_GET['videos'])){
        if(!$user){http_response_code(403);exit;}
        require dirname(__DIR__).'/video-view.php';exit;
    }
    if(isset($_GET['heritage'])){
        if(!$user){http_response_code(403);exit;}
        require dirname(__DIR__).'/heritage-view.php';exit;
    }
    if(isset($_GET['plans'])){
        if(!$user){http_response_code(403);exit;}
        require dirname(__DIR__).'/plan-view.php';exit;
    }
    if(isset($_GET['providers'])){
        if(!$user){http_response_code(403);exit;}
        require dirname(__DIR__).'/provider-view.php';exit;
    }
    if(isset($_GET['places'])){
        if(!$user){http_response_code(403);exit;}
        require dirname(__DIR__).'/place-view.php';exit;
    }
    if(isset($_GET['media'])){
        if(!$user){http_response_code(403);exit;}
        try{media_photo($db,field($_GET,'media',32));}catch(InvalidArgumentException $e){http_response_code(404);exit;}
        require dirname(__DIR__).'/media-view.php';exit;
    }
    if(isset($_GET['photo'])){
        if(!$user){http_response_code(403);exit;}
        $id=field($_GET,'photo',32);
        if(!preg_match('/^[a-f0-9]{32}$/D',$id)){http_response_code(404);exit;}
        $q=$db->prepare('SELECT * FROM photos WHERE id=?');$q->execute([$id]);$p=$q->fetch();$path=$dir.'/photos/'.$id;
        if(!$p||!is_file($path)||is_link($path)||filesize($path)!==(int)$p['bytes']){http_response_code(404);exit;}
        session_write_close();
        header('Content-Type: application/octet-stream');
        header("Content-Disposition: attachment; filename=photo-".$id."; filename*=UTF-8''".rawurlencode($p['filename']));
        header('Content-Length: '.$p['bytes']);readfile($path);exit;
    }
    $rows=[];$photosBy=[];$historyBy=[];$counts=[];$filter='';$search='';$page=1;$hasNext=false;
    if($user){
        $db->sqliteCreateFunction('editor_search_norm','place_norm',1);
        $filter=field($_GET,'state',30);if(!isset(STATES[$filter]))$filter='';
        $search=field($_GET,'q',400);$page=max(1,min(1000,(int)($_GET['page']??1)));
        $sql='SELECT * FROM inbox WHERE 1=1';$args=[];
        if($filter!==''){$sql.=' AND state=?';$args[]=$filter;}
        if($search!==''){$sql.=' AND (instr(editor_search_norm(place_name),?)>0 OR instr(editor_search_norm(place_id),?)>0 OR instr(editor_search_norm(note),?)>0 OR instr(editor_search_norm(author),?)>0 OR id=?)';$term=place_norm($search);array_push($args,$term,$term,$term,$term,$search);}
        $sql.=' ORDER BY created_at DESC,id DESC LIMIT 31 OFFSET '.(($page-1)*30);
        $q=$db->prepare($sql);$q->execute($args);$rows=$q->fetchAll();$hasNext=count($rows)>30;$rows=array_slice($rows,0,30);
        $counts=$db->query('SELECT state,COUNT(*) n FROM inbox GROUP BY state')->fetchAll(PDO::FETCH_KEY_PAIR);
        if($rows){
            $ids=array_column($rows,'id');$in=implode(',',array_fill(0,count($ids),'?'));
            $q=$db->prepare('SELECT * FROM photos WHERE inbox_id IN ('.$in.') ORDER BY id');$q->execute($ids);foreach($q as $r)$photosBy[$r['inbox_id']][]=$r;
            $q=$db->prepare('SELECT audit.*,editors.login FROM audit JOIN editors ON editors.id=audit.editor_id WHERE inbox_id IN ('.$in.') ORDER BY audit.id DESC');$q->execute($ids);foreach($q as $r)$historyBy[$r['inbox_id']][]=$r;
        }
    }
}catch(Throwable $e){error_log('Editor failure: '.$e->getMessage());http_response_code(503);exit('Редакция временно недоступна. Требуется проверка настроек сервера.');}
?><!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Редакция · Прихопёрье</title><link rel="stylesheet" href="style.css"><script src="catalog.js" defer></script><script src="intake.js" defer></script></head>
<body><header><div><strong>Прихопёрье</strong><small>Редакционный кабинет</small></div><?php if($user): ?><form method="post"><input type="hidden" name="csrf" value="<?=h(csrf())?>"><button name="action" value="logout">Выйти</button></form><?php endif; ?></header>
<main><?php if($error): ?><p role="alert" class="error"><?=h($error)?></p><?php endif; ?><?php if($flash): ?><p role="status" class="notice"><?=h($flash)?></p><?php endif; ?>
<?php if(!$user): ?><section><h1>Вход в редакцию</h1><form method="post"><input type="hidden" name="csrf" value="<?=h(csrf())?>"><label>Логин<input name="login" required autocomplete="username"></label><label>Пароль<input name="password" type="password" required autocomplete="current-password"></label><button class="primary" name="action" value="login">Войти</button></form></section>
<?php else: ?>
<?php work_nav(isset($_GET['inbox'])?'inbox':'home'); ?>
<section><div class="top"><div><h2>Мои задания</h2><p class="muted">Персональные назначения и сроки</p></div><a href="?tasks=1&amp;owner=mine">Открыть →</a></div><?php $my=assignment_summary($db,(int)$user['id'],gmdate('Y-m-d')); ?><div class="quality-stats"><a href="?tasks=1&amp;owner=unread"><strong><?=h($my['unread'])?></strong><small>Новые назначения</small></a><a href="?tasks=1&amp;owner=mine&amp;state=due"><strong><?=h($my['due'])?></strong><small>Срок наступил</small></a><a href="?tasks=1&amp;owner=mine&amp;state=waiting"><strong><?=h($my['waiting'])?></strong><small>Ожидают ответа</small></a></div></section>
<section><div class="top"><div><h2>Рабочий стол</h2><p class="muted">Новые материалы и незавершённые задачи.</p></div><a href="?work=1">Все черновики →</a></div><div class="quality-stats"><?php foreach(['new','needs-source','accepted'] as $s): ?><a href="?inbox=1&amp;state=<?=h($s)?>#inbox"><strong><?=h($counts[$s]??0)?></strong><small><?=h(STATES[$s])?></small></a><?php endforeach; ?></div></section>
<section><details><summary>Все разделы и настройки</summary><div class="module-grid">
<?php foreach(['places'=>'Места','providers'=>'Организации и услуги','plans'=>'Маршруты и афиша','heritage'=>'История и статьи','videos'=>'Авторы и видео','compare'=>'Тогда и сейчас','quality'=>'Качество каталога','publish'=>'Центр публикаций','tasks'=>'Редакционные задания','partners'=>'Партнёры и сотрудничество','health'=>'Диагностика сервера'] as $key=>$label): ?><a href="?<?=h($key)?>=1"><?=h($label)?> →</a><?php endforeach; ?><?php if(staff_manager($user)): ?><a href="?staff=1">Сотрудники →</a><?php endif; ?></div><p class="muted"><?php if($catalog): ?><?=h(count($catalog['places']))?> мест · версия <?=h(substr($catalog['sha'],0,8))?> · <?=h($catalog['fetched_at'])?><?php else: ?>Каталог не загружен. Приём материалов доступен.<?php endif; ?></p><form method="post"><input type="hidden" name="csrf" value="<?=h(csrf())?>"><button name="action" value="catalog-refresh">Обновить каталог</button></form></details></section>
<?php $freeSpace=@disk_free_space($dir);if($freeSpace!==false&&$freeSpace<STORAGE_WARNING): ?><p class="notice">Мало свободного места для фотографий. Проверьте <a href="?health=1">состояние хранилища</a>. Не удаляйте исходники до подтверждения приёма.</p><?php endif; ?><section id="intake"><h1>Принять материалы</h1><p>Фото и текст сохраняются в закрытом хранилище, без публикации на сайте.</p><form method="post" id="intake-form" enctype="multipart/form-data"><input type="hidden" name="csrf" value="<?=h(csrf())?>"><input type="hidden" name="action" value="add"><input type="hidden" name="submission_token" value="<?=h(intake_form_token())?>"><?php catalog_select($catalog,is_string($_POST['place_id']??null)?$_POST['place_id']:''); ?><label>Название, если места пока нет в каталоге<input name="place_name" maxlength="250" value="<?=h(is_string($_POST['place_name']??null)?$_POST['place_name']:'')?>"></label><label>Что прислали<textarea name="note" rows="4" maxlength="10000"><?=h(is_string($_POST['note']??null)?$_POST['note']:'')?></textarea></label><div class="grid"><label>Автор / источник<input name="author" maxlength="250" value="<?=h(is_string($_POST['author']??null)?$_POST['author']:'')?>"></label><label>Права на размещение<select name="rights"><?php foreach(RIGHTS as $k=>$label): ?><option value="<?=h($k)?>" <?=($_POST['rights']??'unknown')===$k?'selected':''?>><?=h($label)?></option><?php endforeach; ?></select></label></div><label>Фотографии — до 10 за раз, JPEG / PNG / WebP<input type="file" name="photos[]" accept="image/jpeg,image/png,image/webp" multiple></label><p class="muted">До 15 МБ на файл, до 60 МБ суммарно. Оригиналы не изменяются.</p><p id="upload-summary" aria-live="polite"></p><button class="primary" type="submit">Сохранить материалы</button></form></section>
<section id="inbox"><h2>Входящие материалы</h2><form method="get" action="./#inbox" class="grid"><input type="hidden" name="inbox" value="1"><label>Поиск<input type="search" name="q" value="<?=h($search)?>" placeholder="Место, автор, текст"></label><label>Статус<select name="state"><option value="">Все записи</option><?php foreach(STATES as $k=>$label): ?><option value="<?=h($k)?>" <?=$filter===$k?'selected':''?>><?=h($label)?> (<?=h($counts[$k]??0)?>)</option><?php endforeach; ?></select></label><button>Найти</button></form>
<?php if(!$rows): ?><p>Записей пока нет.</p><?php endif; ?>
<?php foreach($rows as $r): ?><article class="item"><div class="top"><h3><?=h($r['place_name']?:($r['place_id']?:'Место не определено'))?></h3><span class="status"><?=h(STATES[$r['state']]??$r['state'])?></span></div><p class="muted"><?=h($r['created_at'])?><?php if(isset($catalog['places'][$r['place_id']])): ?> · <a target="_blank" rel="noopener noreferrer" href="https://prikhoperye.tosborisoglebsk.ru/mesta/<?=h($r['place_id'])?>/">Открыть место на портале</a><?php endif; ?></p><p class="note"><?=h($r['note'])?></p><p>Автор: <?=h($r['author']?:'не указан')?> · <?=h(RIGHTS[$r['rights']]??$r['rights'])?></p>
<?php foreach($photosBy[$r['id']]??[] as $p): ?><p><a href="?photo=<?=h($p['id'])?>">Скачать <?=h($p['filename'])?></a> · <a href="?media=<?=h($p['id'])?>">Редактировать фото</a> <span class="muted"><?=h($p['width'])?> × <?=h($p['height'])?> · <?=h(round($p['bytes']/1048576,2))?> МБ</span></p><?php endforeach; ?>
<?php
$q=$db->prepare('SELECT d.id,d.mode,d.body,a.archived_at FROM place_drafts d JOIN place_draft_materials m ON m.draft_id=d.id LEFT JOIN place_draft_archive a ON a.draft_id=d.id WHERE m.inbox_id=? ORDER BY d.updated_at DESC');
$q->execute([$r['id']]);$linkedDrafts=$q->fetchAll();
?>
<div class="draft-links"><strong>Связанные черновики</strong>
<?php foreach($linkedDrafts as $ld): $lb=json_decode($ld['body'],true,512,JSON_THROW_ON_ERROR); ?><p><a href="?places=1&amp;draft=<?=h($ld['id'])?>"><?=h(($lb['place']['name']??$lb['identity']['name']??'')?:'Новое место')?></a><?= $ld['archived_at']?' · Архив':'' ?></p><?php endforeach; ?>
<?php if(isset($catalog['visits'])&&$r['state']!=='rejected'): ?>
<?php if($r['place_id']!==''&&isset($catalog['places'][$r['place_id']])): ?>
<form method="post"><input type="hidden" name="csrf" value="<?=h(csrf())?>"><input type="hidden" name="inbox_id" value="<?=h($r['id'])?>"><input type="hidden" name="mode" value="edit"><input type="hidden" name="place_id" value="<?=h($r['place_id'])?>"><button name="action" value="place-new">Уточнить место из этого материала</button></form>
<?php elseif($r['place_id']===''): ?>
<form method="post"><input type="hidden" name="csrf" value="<?=h(csrf())?>"><input type="hidden" name="inbox_id" value="<?=h($r['id'])?>"><input type="hidden" name="mode" value="new"><button name="action" value="place-new">Создать черновик нового места</button></form>
<?php endif; ?><?php endif; ?></div>
<?php if(release_locked($db,$r['id'])): ?><p class="notice">Материал участвует в выпуске. Изменения временно заблокированы; откройте карточку снимка для управления выпуском.</p><?php elseif($r['state']!=='published'): ?><details><summary>Исправить поступившие сведения</summary><form method="post"><input type="hidden" name="csrf" value="<?=h(csrf())?>"><input type="hidden" name="id" value="<?=h($r['id'])?>"><input type="hidden" name="version" value="<?=h($r['version'])?>"><?php catalog_select($catalog,$r['place_id']); ?><label>Название, если места нет в каталоге<input name="place_name" value="<?=h($r['place_name'])?>"></label><label>Описание<textarea name="note" rows="3"><?=h($r['note'])?></textarea></label><div class="grid"><label>Автор / источник<input name="author" value="<?=h($r['author'])?>"></label><label>Права<select name="rights"><?php foreach(RIGHTS as $k=>$label): ?><option value="<?=h($k)?>" <?=$r['rights']===$k?'selected':''?>><?=h($label)?></option><?php endforeach; ?></select></label></div><button name="action" value="edit-intake">Сохранить исправления</button></form></details><form method="post"><input type="hidden" name="csrf" value="<?=h(csrf())?>"><input type="hidden" name="id" value="<?=h($r['id'])?>"><input type="hidden" name="version" value="<?=h($r['version'])?>"><div class="grid"><label>Статус<select name="state"><?php foreach(STATES as $k=>$label): if($k==='published')continue; ?><option value="<?=h($k)?>" <?=$r['state']===$k?'selected':''?>><?=h($label)?></option><?php endforeach; ?></select></label><label>Комментарий к решению<input name="decision" maxlength="2000"></label></div><button name="action" value="state">Записать решение</button></form><?php endif; ?>
<details><summary>История решений</summary><?php foreach($historyBy[$r['id']]??[] as $a): ?><p><?=h($a['created_at'])?> · <?=h($a['login'])?> · <?=h(STATES[$a['new_state']]??$a['new_state'])?> · <?=h($a['note'])?></p><?php endforeach; ?></details></article><?php endforeach; ?>
<nav class="top"><?php if($page>1): ?><a href="?<?=h(http_build_query(['inbox'=>1,'q'=>$search,'state'=>$filter,'page'=>$page-1]))?>#inbox">← Назад</a><?php endif; ?><?php if($hasNext): ?><a href="?<?=h(http_build_query(['inbox'=>1,'q'=>$search,'state'=>$filter,'page'=>$page+1]))?>#inbox">Следующая →</a><?php endif; ?></nav></section><?php endif; ?></main></body></html>
