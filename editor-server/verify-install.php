<?php
declare(strict_types=1);
// CLI: check an extracted, trusted installation before setup. Never use as an HTTP endpoint.
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
try{
    $root=__DIR__;
    if(count($argv)!==2||!preg_match('/^[a-f0-9]{40}$/D',$argv[1]))throw new InvalidArgumentException('Usage: php verify-install.php EXPECTED_COMMIT_SHA');
    $manifestPath=$root.'/install-manifest.json';
    if(!is_file($manifestPath)||is_link($manifestPath)||filesize($manifestPath)>131072)throw new RuntimeException('Invalid installation manifest');
    $m=json_decode(file_get_contents($manifestPath),true,64,JSON_THROW_ON_ERROR);
    if(($m['schema']??'')!=='prikhoperye-editor-install-v1'||($m['revision']??'')!==$argv[1]||!is_array($m['files']??null)||count($m['files'])>200)throw new RuntimeException('Unexpected manifest revision or format');
    foreach(['verify-install.php','setup.php','lib.php','public/index.php','public/style.css','maintenance.py'] as $required)if(!isset($m['files'][$required]))throw new RuntimeException('Missing required manifest file: '.$required);
    $web=[];
    foreach($m['files'] as $name=>$digest){
        if(!is_string($name)||!preg_match('~^(?:public/)?[a-zA-Z0-9][a-zA-Z0-9._-]*$~D',$name)||!is_string($digest)||!preg_match('/^[a-f0-9]{64}$/D',$digest))throw new RuntimeException('Unexpected manifest entry');
        $path=$root.'/'.$name;
        if(!is_file($path)||is_link($path)||is_link(dirname($path))||!hash_equals($digest,hash_file('sha256',$path)))throw new RuntimeException('File missing, unsafe or modified: '.$name);
        if(str_starts_with($name,'public/'))$web[]=substr($name,7);
    }
    $actual=array_values(array_diff(scandir($root.'/public'),['.','..']));
    sort($web);sort($actual);
    if($actual!==$web)throw new RuntimeException('Unexpected extra or missing files in public directory');
    echo 'Verified '.count($m['files']).' files, revision '.$m['revision'].PHP_EOL;
}catch(Throwable $e){fwrite(STDERR,$e->getMessage().PHP_EOL);exit(1);}
