<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require __DIR__.'/lib.php';require __DIR__.'/service-mode.php';
umask(0077);
try{
 if(count($argv)!==2)throw new InvalidArgumentException('Usage: php service.php on|off|status');
 echo service_mode(private_dir(),$argv[1]).PHP_EOL;
}catch(Throwable $e){fwrite(STDERR,$e->getMessage().PHP_EOL);exit(1);}
