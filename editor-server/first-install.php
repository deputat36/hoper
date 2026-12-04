<?php
declare(strict_types=1);
// Initial provisioning only, no password in args, no auto deployment, no overwriting existing data.
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
umask(0077);
function step(array $args,mixed $stdin=null):void{
 $spec=[0=>is_resource($stdin)?$stdin:STDIN,1=>STDOUT,2=>STDERR];
 $p=proc_open([PHP_BINARY,...$args],$spec,$pipes,__DIR__);
 if(!is_resource($p)||proc_close($p)!==0)throw new RuntimeException('Installation step failed: '.$args[0]);
}
try{
 if(count($argv)!==4||!preg_match('/^[a-f0-9]{40}$/D',$argv[1])||!preg_match('/^[a-zA-Z0-9._-]{3,64}$/D',$argv[2]))throw new InvalidArgumentException('Usage: php first-install.php EXPECTED_COMMIT_SHA LOGIN CATALOG_ARCHIVE (password on stdin)');
 if(!function_exists('proc_open'))throw new RuntimeException('PHP proc_open disabled. Follow manual installation instructions.');
 require __DIR__.'/lib.php';
 $dir=private_dir();
 if((fileperms($dir)&0077)!==0)throw new RuntimeException('Private directory must have mode 0700.');
 if(array_diff(scandir($dir),['.','..']))throw new RuntimeException('Private directory must be empty. Use the manual upgrade procedure for an existing installation.');
 $archive=realpath($argv[3]);
 if(!$archive||!is_file($archive))throw new RuntimeException('Catalog archive missing.');
 step(['verify-install.php',$argv[1]]);
 // Validate requirements before creating any account. CLI upload defaults are not web settings.
 step(['-d','upload_max_filesize=15M','-d','post_max_size=70M','-d','max_file_uploads=11','-d','file_uploads=1','preflight.php']);
 // Load the public snapshot before asking setup to read a password from stdin.
 step(['catalog-sync.php','--offline',$archive]);
 step(['setup.php',$argv[2]]);
 echo "Local initialization completed. Verify actual HTTPS, web settings and backup restoration before use.\n";
}catch(Throwable $e){fwrite(STDERR,$e->getMessage()."\nDo not delete an existing data directory. Inspect the failed step and follow the manual procedure.\n");exit(1);}
