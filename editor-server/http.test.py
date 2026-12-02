#!/usr/bin/env python3
"""Exercise the actual front controller and uploads on loopback with a test-only HTTPS marker.
This is not a TLS test. Never deploy the temporary router.
"""
import http.client
import fcntl
import io
import json
import os
import re
import socket
import sqlite3
import subprocess
import tempfile
import time
import zipfile
from pathlib import Path
from urllib.parse import urlencode
from PIL import Image

SOURCE=Path(__file__).resolve().parent.parent
ROOT=Path(os.environ.get('EDITOR_TEST_INSTALL',str(SOURCE/'editor-server'))).resolve()
def check(ok,msg):
    if not ok:raise AssertionError(msg)
with tempfile.TemporaryDirectory(prefix='hoper-web-test-') as tmp:
    root=Path(tmp);data=root/'private';data.mkdir(mode=0o700)
    env={**os.environ,'PRIKHOPERYE_EDITOR_DATA':str(data)}
    password='fixture-password-12345'
    subprocess.run(['php',str(ROOT/'setup.php'),'editor'],env=env,input=password+'\n',text=True,check=True)
    # Bootstrap the actual public snapshot without external requests.
    archive=root/'bootstrap.zip'
    subprocess.run(['python3',str(SOURCE/'scripts/package-catalog-bootstrap.py'),str(archive),'--revision',os.environ.get('EDITOR_TEST_CATALOG_REV','HEAD')],check=True)
    subprocess.run(['php',str(ROOT/'catalog-sync.php'),'--offline',str(archive)],env=env,check=True)
    original_cache=(data/'catalog.json').read_bytes()
    actual=json.loads(original_cache)
    check(len(actual['places'])>0 and 'profiles' in actual and 'video' in actual,'Full offline bootstrap')
    corrupt=root/'corrupt.zip'
    with zipfile.ZipFile(archive) as source,zipfile.ZipFile(corrupt,'w') as dest:
        for name in source.namelist():
            dest.writestr(name,b'bad' if name=='providers.json' else source.read(name))
    check(subprocess.run(['php',str(ROOT/'catalog-sync.php'),'--offline',str(corrupt)],env=env,capture_output=True).returncode!=0,'Corrupt bootstrap rejected')
    check((data/'catalog.json').read_bytes()==original_cache,'Failed bootstrap preserves cache')
    router=root/'router.php'
    router.write_text("<?php $_SERVER['HTTPS']='on'; if (parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH)==='/') {require "+repr(str(ROOT/'public/index.php'))+"; return true;} return false;")
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
    log=root/'server.log'
    with log.open('wb') as stream:
        process=subprocess.Popen(['php','-d','upload_max_filesize=15M','-d','post_max_size=70M','-d','memory_limit=384M','-S','127.0.0.1:'+str(port),'-t',str(ROOT/'public'),str(router)],env=env,stdout=stream,stderr=stream)
        cookie=''
        def req(method,path,body=None,content_type=None,send_cookie=True):
            global cookie
            headers={}
            if content_type:headers['Content-Type']=content_type
            if cookie and send_cookie:headers['Cookie']=cookie
            c=http.client.HTTPConnection('127.0.0.1',port,timeout=10)
            try:
                c.request(method,path,body=body,headers=headers)
                r=c.getresponse();payload=r.read();new=r.getheader('Set-Cookie')
                if new and send_cookie:cookie=new.split(';',1)[0]
                return r.status,payload,r.getheaders()
            finally:c.close()
        def form(path,fields):
            return req('POST',path,urlencode(fields),'application/x-www-form-urlencoded')
        def csrf(html):
            return re.search(rb'name="csrf" value="([a-f0-9]{64})"',html)[1].decode()
        try:
            for i in range(50):
                try:
                    status,html,headers=req('GET','/');break
                except OSError:time.sleep(.1)
            else:raise AssertionError('PHP did not start')
            check(status==200 and 'Вход в редакцию'.encode() in html,'Login page')
            check(any(k.lower()=='set-cookie' and 'secure' in v.lower() and 'httponly' in v.lower() for k,v in headers),'Secure session cookie')
            token=csrf(html)
            check(form('/',{'action':'login','csrf':'bad','login':'editor','password':password})[0]==400,'CSRF rejected')
            check(form('/',{'action':'login','csrf':token,'login':'editor','password':password})[0]==303,'Login works')
            status,html,_=req('GET','/');check(status==200 and 'Принять материалы'.encode() in html,'Authenticated dashboard');token=csrf(html)
            # Maintenance is global, not an ordinary editor setting. No database or session mutation while paused.
            def service(action,ok=True):
                result=subprocess.run(['php',str(ROOT/'service.php'),action],env=env,capture_output=True,text=True)
                check((result.returncode==0)==ok,'Maintenance command: '+action)
                return result.stdout.strip()
            with (data/'service.lock').open('rb') as guard:
                fcntl.flock(guard,fcntl.LOCK_SH)
                service('on',ok=False)
                check(service('status')=='open','Busy request prevents maintenance switch')
            check(service('on')=='paused','Pause editor')
            before=(data/'editor.sqlite').read_bytes()
            for path in ['/','/?tasks=1','/?staff=1','/?photo='+'a'*32]:
                check(req('GET',path)[0]==503,'Maintenance GET blocked')
            check(form('/',{'csrf':token,'action':'add','note':'Must not be accepted','rights':'unknown'})[0]==503,'Maintenance write blocked')
            check((data/'editor.sqlite').read_bytes()==before,'Paused database unchanged')
            worker=subprocess.run(['python3',str(ROOT/'release-worker.py'),'--data',str(data)],env=env,capture_output=True,text=True)
            check(worker.returncode==0 and 'Maintenance mode active' in worker.stdout,'Paused release worker skipped')
            check(service('off')=='open','Resume editor')
            check(req('GET','/')[0]==200,'Session resumes after maintenance')
            # Visit each module on the real snapshot with and without authentication.
            for path,label in [('places','Черновики'),('providers','Организации и услуги'),('plans','Маршруты и события'),('heritage','История, личности и статьи'),('videos','Авторы, видео и плейлисты'),('compare','Тогда и сейчас'),('quality','Центр качества каталога'),('health','Проверка рабочего сервера'),('work','Продолжить работу'),('tasks','Редакционные задания'),('partners','Партнёры и сотрудничество'),('publish','Центр публикаций')]:
                check(req('GET','/?'+path+'=1',send_cookie=False)[0]==403,'Anonymous module rejected: '+path)
                status,html,_=req('GET','/?'+path+'=1')
                check(status==200 and label.encode() in html,'Authenticated module: '+path)
            status,html,_=req('GET','/?health=1')
            check(status==200 and 'Хранилище материалов'.encode() in html and 'Оригиналы'.encode() in html and 'Настроенный бюджет кабинета'.encode() in html,'Storage diagnostics')
            check('Не установлен'.encode() in html,'Default storage budget not invented')
            # The first account on a fresh install has explicit staff management.
            status,html,_=req('GET','/?staff=1')
            check(status==200 and 'Сотрудники'.encode() in html,'Manager staff screen')
            check(req('GET','/?staff=1',send_cookie=False)[0]==403,'Anonymous staff screen denied')
            staffpw='fixture-staff-12345'
            create={'csrf':token,'action':'staff-create','login':'staff-fixture','role':'editor','password':staffpw,'current_password':password}
            check(form('/',{**create,'current_password':'incorrect'})[0]==400,'Manager password confirmation required')
            check(form('/',create)[0]==303,'Create ordinary editor via web')
            check(form('/',create)[0]==400,'Duplicate account rejected')
            status,html,_=req('GET','/?staff=1')
            check(status==200 and b'staff-fixture' in html and staffpw.encode() not in html,'No credential disclosure')
            match=re.search(rb'name="target" value="(\d+)"><input type="hidden" name="version" value="([a-f0-9]{64})"',html)
            target,version=[x.decode() for x in match.groups()]
            manager_cookie=cookie;cookie=''
            status,html,_=req('GET','/');stafftoken=csrf(html)
            check(form('/',{'csrf':stafftoken,'action':'login','login':'staff-fixture','password':staffpw})[0]==303,'Ordinary editor login')
            status,html,_=req('GET','/');stafftoken=csrf(html)
            check(status==200 and 'Принять материалы'.encode() in html,'Ordinary editor retains editorial access')
            check(req('GET','/?staff=1')[0]==403,'Ordinary editor cannot manage accounts')
            check(form('/',{**create,'csrf':stafftoken,'login':'forbidden','current_password':staffpw})[0]==403,'Forged account creation denied')
            ordinary_cookie=cookie;cookie=manager_cookie
            change={'csrf':token,'target':target,'version':version,'current_password':password}
            check(form('/',{**change,'action':'staff-role','role':'manager'})[0]==400,'Web cannot grant manager')
            check(form('/',{**change,'action':'staff-role','role':'intake'})[0]==303,'Manager changes employee role')
            check(form('/',{**change,'action':'staff-disable'})[0]==400,'Stale account change rejected')
            cookie=ordinary_cookie
            check('Вход в редакцию'.encode() in req('GET','/')[1],'Role change revokes old session')
            status,html,_=req('GET','/');stafftoken=csrf(html)
            check(form('/',{'csrf':stafftoken,'action':'login','login':'staff-fixture','password':staffpw})[0]==303,'New role login')
            check('Передать материалы'.encode() in req('GET','/')[1],'Changed role restricted')
            check(req('GET','/?staff=1')[0]==403,'Intake cannot manage accounts')
            cookie=manager_cookie
            status,html,_=req('GET','/?staff=1')
            match=re.search(rb'name="target" value="(\d+)"><input type="hidden" name="version" value="([a-f0-9]{64})"',html)
            target,version=[x.decode() for x in match.groups()]
            check(form('/',{'csrf':token,'action':'staff-disable','target':target,'version':version,'current_password':password})[0]==303,'Manager disables employee')
            pid_quality=next(iter(actual['places']))
            # Manual tasks can be created even without a verified public place.
            status,_,headers=form('/',{'csrf':token,'action':'task-new','kind':'manual','title':'Проверить сведения','place_id':pid_quality})
            check(status==303,'Create research task')
            task_location=next(v for k,v in headers if k.lower()=='location')
            tid=task_location.split('task=')[1]
            status,html,_=req('GET','/'+task_location)
            check(status==200 and 'История работы'.encode() in html,'Task detail')
            check(req('GET','/'+task_location,send_cookie=False)[0]==403,'Anonymous task detail rejected')
            status,_,_=form('/',{'csrf':token,'action':'task-save','task':tid,'version':'1','state':'waiting','priority':'high','due':'2027-01-15','result':'Запрос отправлен','checked':'','source_url':''})
            check(status==303,'Schedule follow-up')
            status,html,_=req('GET','/?tasks=1&state=waiting')
            check(status==200 and tid.encode() in html and 'Ожидает ответа'.encode() in html,'Waiting task filter')
            check(form('/',{'csrf':token,'action':'task-save','task':tid,'version':'1','state':'working','priority':'normal','result':'stale'})[0]==400,'Reject stale task save')
            # Personal assignment and explicit acknowledgement on the existing task.
            check(form('/',{'csrf':token,'action':'task-assign','task':tid,'version':'2','assignee':target})[0]==400,'Disabled staff cannot receive assignment')
            db=sqlite3.connect(data/'editor.sqlite')
            manager_id=str(db.execute("SELECT id FROM editors WHERE login='editor'").fetchone()[0]);db.close()
            check(form('/',{'csrf':token,'action':'task-assign','task':tid,'version':'2','assignee':manager_id})[0]==303,'Manager assigns task')
            status,html,_=req('GET','/?tasks=1&owner=unread')
            check(status==200 and tid.encode() in html and 'Новое назначение'.encode() in html,'Personal unread assignment')
            status,html,_=req('GET','/'+task_location)
            check(status==200 and 'Ознакомился с назначением'.encode() in html,'Acknowledgement form')
            check(form('/',{'csrf':token,'action':'task-ack','task':tid,'version':'3'})[0]==303,'Acknowledge assignment')
            status,html,_=req('GET','/?tasks=1&owner=unread')
            check(status==200 and tid.encode() not in html,'Read assignment no longer unread')
            status,html,_=req('GET','/?tasks=1&owner=mine')
            check(status==200 and tid.encode() in html,'Assignment stays in personal queue')
            status,_,headers=form('/',{'csrf':token,'action':'partner-new','name':'Тестовый музей','type':'museum','locality':'Тестовый город'})
            check(status==303,'Create partner')
            partner_location=next(v for k,v in headers if k.lower()=='location')
            partner_id=partner_location.split('partner=')[1]
            status,html,_=req('GET','/'+partner_location)
            check(status==200 and 'История общения'.encode() in html,'Partner detail')
            check(req('GET','/'+partner_location,send_cookie=False)[0]==403,'Anonymous partner denied')
            status,_,_=form('/',{'csrf':token,'action':'partner-save','partner':partner_id,'version':'1','name':'Тестовый музей','type':'museum','locality':'Тестовый город','state':'discussion','contact_details':'PRIVATE-CONTACT-FIXTURE','contact_basis':'Test fixture'})
            check(status==303,'Save private contact')
            check(b'PRIVATE-CONTACT-FIXTURE' not in req('GET','/?partners=1')[1],'Private contact not in partner list')
            check(b'PRIVATE-CONTACT-FIXTURE' in req('GET','/'+partner_location)[1],'Authenticated contact detail')
            check(form('/',{'csrf':token,'action':'partner-interaction','partner':partner_id,'version':'2','channel':'meeting','occurred':'2026-01-01','summary':'Тестовая встреча'})[0]==303,'Interaction saved')
            check(form('/',{'csrf':token,'action':'partner-task-link','partner':partner_id,'version':'3','task_id':tid})[0]==303,'Existing task linked')
            status,html,_=req('GET','/'+task_location)
            check(status==200 and partner_id.encode() in html,'Reciprocal task link')
            b=io.BytesIO();Image.new('RGB',(800,400),(23,90,120)).save(b,format='JPEG');raw=b.getvalue()
            boundary='fixtureBoundary987654'
            parts=[]
            status,html,_=req('GET','/')
            receipt_token=re.search(rb'name="submission_token" value="([a-f0-9]{32})"',html)[1].decode()
            for name,value in {'csrf':token,'action':'add','submission_token':receipt_token,'place_name':'Тестовое место','note':'Тестовая запись','rights':'unknown','place_id':'','author':'Тестовый автор'}.items():
                parts.append(('--'+boundary+'\r\nContent-Disposition: form-data; name="'+name+'"\r\n\r\n'+value+'\r\n').encode())
            parts.append(('--'+boundary+'\r\nContent-Disposition: form-data; name="photos[]"; filename="fixture.jpg"\r\nContent-Type: image/jpeg\r\n\r\n').encode()+raw+b'\r\n')
            body=b''.join(parts)+('--'+boundary+'--\r\n').encode()
            check(req('POST','/',body,'multipart/form-data; boundary='+boundary)[0]==303,'Photo upload')
            check(req('POST','/',body,'multipart/form-data; boundary='+boundary)[0]==303,'Identical multipart retry accepted')
            db=sqlite3.connect(data/'editor.sqlite')
            check(db.execute('SELECT count(*) FROM intake_receipts WHERE token=?',(receipt_token,)).fetchone()[0]==1,'One receipt per retry')
            check(db.execute('SELECT count(*) FROM photos').fetchone()[0]==1,'Retry did not duplicate photo')
            check(db.execute('SELECT count(*) FROM inbox').fetchone()[0]==1,'Retry did not duplicate material')
            receipt_id=db.execute('SELECT inbox_id FROM intake_receipts WHERE token=?',(receipt_token,)).fetchone()[0];db.close()
            check(receipt_id.encode() in req('GET','/')[1],'Acceptance number visible')
            check(req('POST','/',body.replace('Тестовая запись'.encode(),'Изменённая запись'.encode(),1),'multipart/form-data; boundary='+boundary)[0]==400,'Changed content cannot reuse receipt token')
            check(form('/',{'csrf':token,'action':'add','note':'Missing submission token','rights':'unknown'})[0]==400,'Submission token required')
            db=sqlite3.connect(data/'editor.sqlite')
            pid=db.execute('SELECT id FROM photos').fetchone()[0];db.close()
            check((data/'photos'/pid).read_bytes()==raw,'Original preserved')
            check(req('GET','/?photo='+pid,send_cookie=False)[0]==403,'Anonymous original rejected')
            check(req('GET','/?photo='+pid)[1]==raw,'Authenticated download')
            status,html,_=req('GET','/?media='+pid);check(status==200,'Photo editor');token=csrf(html)
            check(form('/?media='+pid,{'action':'media-prepare','csrf':token,'id':pid})[0]==303,'Prepare derivatives')
            check(req('GET','/?derivative='+pid,send_cookie=False)[0]==403,'Anonymous preview rejected')
            status,webp,_=req('GET','/?derivative='+pid)
            check(status==200 and webp[:4]==b'RIFF' and webp[8:12]==b'WEBP','Authenticated WebP')
            for path in ('/lib.php','/setup.php','/private/editor.sqlite','/photos/'+pid):
                check(req('GET',path,send_cookie=False)[0]==404,'Private path not exposed: '+path)
            # Real ZIP generated by the installed web application against the actual public snapshot.
            db=sqlite3.connect(data/'editor.sqlite')
            iid,iv=db.execute('SELECT i.id,i.version FROM inbox i JOIN photos p ON p.inbox_id=i.id WHERE p.id=?',(pid,)).fetchone()
            generation=db.execute('SELECT generation FROM photo_derivatives WHERE photo_id=?',(pid,)).fetchone()[0];db.close()
            check(form('/',{'csrf':token,'action':'edit-intake','id':iid,'version':iv,'place_id':'','place_name':'Тестовое место','note':'Тестовая запись PRIVATE-INTAKE-FIXTURE','author':'PRIVATE-AUTHOR-FIXTURE','rights':'confirmed'})[0]==303,'Confirm intake rights')
            check(form('/',{'csrf':token,'action':'media-save','id':pid,'version':'0','title':'CI fixture only','alt':'CI fixture only','author':'CI fixture only','taken':'2026','rights':'permission','evidence':'PRIVATE-PROOF-FIXTURE'})[0]==303,'Save public photo metadata')
            actual_place=next(iter(actual['places']))
            check(form('/',{'csrf':token,'action':'links-save','id':pid,'links_version':'0','catalog_sha':actual['sha'],'places[]':actual_place})[0]==303,'Link actual public place')
            db=sqlite3.connect(data/'editor.sqlite');iv=db.execute('SELECT version FROM inbox WHERE id=?',(iid,)).fetchone()[0];db.close()
            check(form('/',{'csrf':token,'action':'state','id':iid,'version':iv,'state':'accepted','decision':'CI only'})[0]==303,'Accept checked material')
            status,html,_=req('GET','/?publish=1&kind=photo&state=ready')
            check(status==200 and pid.encode() in html,'Photo ready in publication center')
            params={'csrf':token,'action':'media-handoff','id':pid,'links_version':'1','metadata_version':'1','catalog_sha':actual['sha'],'generation':generation}
            check(form('/',params)[0]==400,'Valid photo export without confirmation rejected')
            status,package,_=form('/',{**params,'public_confirm':'1'})
            check(status==200,'Actual photo package export')
            with zipfile.ZipFile(io.BytesIO(package)) as z:
                m=json.loads(z.read('photo-release.json'))
                check(m['base']==actual['sha'] and m['targets'][0]['place_id']==actual_place,'Package bound to catalog and place')
                check(len(z.namelist())==3 and all(b'PRIVATE-' not in z.read(n) for n in z.namelist()),'No private data in package')
            if os.environ.get('EDITOR_TEST_PHOTO_PACKAGE'):
                with open(os.environ['EDITOR_TEST_PHOTO_PACKAGE'],'xb') as out:out.write(package)
            # Pin a public catalog fixture locally; no external network in CI.
            cache={'sha':'a'*40,'fetched_at':'2026-01-01','places':{'museum':{'id':'museum','name':'Музей','locality':'Борисоглебск','area':'БГО','region':'Воронежская область','address':'','category':'museums','aliases':[],'cover':None}},'visits':{'places':{},'sources':{}}}
            (data/'catalog.json').write_text(json.dumps(cache,ensure_ascii=False),encoding='utf-8')
            db=sqlite3.connect(data/'editor.sqlite')
            iid=db.execute('SELECT inbox_id FROM photos WHERE id=?',(pid,)).fetchone()[0];db.close()
            check(req('GET','/?places=1',send_cookie=False)[0]==403,'Anonymous draft access denied')
            status,_,headers=form('/',{'csrf':token,'action':'place-new','mode':'new','inbox_id':iid})
            check(status==303,'Create draft from intake')
            location=next(v for k,v in headers if k.lower()=='location')
            status,html,_=req('GET','/'+location)
            check(status==200 and 'Связанные материалы'.encode() in html and 'Тестовая запись'.encode() in html and b'fixture.jpg' in html,'Draft includes original material and linked photo')
            did=location.split('draft=')[1]
            status,html,_=req('GET','/?work=1')
            check(status==200 and did.encode() in html and 'Тестовое место'.encode() in html,'Unified queue includes new draft')
            status,html,_=req('GET','/?q='+urlencode({'q':'ТЕСТОВОЕ МЕСТО'}).split('=',1)[1])
            check(status==200 and b'fixture.jpg' in html,'Inbox Russian case-insensitive search')
            check(form('/',{'csrf':token,'action':'place-archive','draft':did,'version':'1'})[0]==303,'Archive draft')
            status,html,_=req('GET','/'+location)
            check(status==200 and 'Вернуть в работу'.encode() in html and 'Сохранить черновик'.encode() not in html,'Archive is read-only')
            status,html,_=req('GET','/?work=1&group=archived')
            check(status==200 and did.encode() in html and 'В архиве'.encode() in html,'Archived draft is visible in unified queue')
            check(form('/',{'csrf':token,'action':'place-restore','draft':did,'version':'2'})[0]==303,'Restore draft')
            status,html,_=req('GET','/?work=1&group=archived')
            check(status==200 and did.encode() not in html,'Restored draft leaves archive filter')
            check(req('GET','/?assistant=1&draft='+did,send_cookie=False)[0]==403,'Anonymous assistant rejected')
            status,html,_=req('GET','/?assistant=1&draft='+did)
            check(status==200 and 'Разбор материала'.encode() in html,'Authenticated assistant')
            check(form('/',{'csrf':token,'action':'assist-store','draft':did,'draft_version':'3','review_version':'0','excerpt':'Музей работает с 10:00 до 17:00.'})[0]==303,'Assistant local review')
            status,html,_=req('GET','/?assistant=1&draft='+did)
            check(status==200 and 'Добавить как непроверенный факт'.encode() in html,'Assistant suggestions')
            check(form('/',{'csrf':token,'action':'assist-apply','draft':did,'draft_version':'3','review_version':'1','index':'0'})[0]==303,'Transfer unconfirmed suggestion')
            db=sqlite3.connect(data/'editor.sqlite')
            draft=json.loads(db.execute('SELECT body FROM place_drafts WHERE id=?',(did,)).fetchone()[0]);db.close()
            check(draft['facts']['hours']['confirmed'] is False,'Assistant does not approve facts')
            status,html,_=req('GET','/?publish=1&state=all')
            check(status==200 and did.encode() in html and pid.encode() in html,'Publication center includes saved draft and photo')
            status,html,_=req('GET','/?publish=1&kind=place&state=blocked')
            check(status==200 and did.encode() in html and 'Проверьте факт'.encode() in html,'Unconfirmed fact blocks publication readiness')
            status,html,_=req('GET','/?publish=1&kind=place&state=ready')
            check(status==200 and did.encode() not in html,'Unconfirmed draft not ready')
            check(form('/',{'csrf':token,'action':'media-handoff','id':pid,'metadata_version':'1','links_version':'0','generation':'a'*32,'catalog_sha':'a'*40})[0]==400,'Manual photo export requires explicit confirmation')
            subprocess.run(['php',str(ROOT/'setup.php'),'editor'],env=env,input=password+'-new\n',text=True,check=True)
            check(req('GET','/?health=1')[0]==403,'Password change revokes old session')
            status,html,_=req('GET','/');token=csrf(html)
            check(form('/',{'action':'login','csrf':token,'login':'editor','password':password+'-new'})[0]==303,'Login with reset password')
            status,html,_=req('GET','/');token=csrf(html)
            check(form('/',{'csrf':token,'action':'logout'})[0]==303,'Logout')
            check(req('GET','/?photo='+pid)[0]==403,'Logged-out access denied')
            def account(*args,ok=True):
                result=subprocess.run(['php',str(ROOT/'accounts.php'),*args],env=env,capture_output=True,text=True)
                check((result.returncode==0)==ok,'Account command: '+str(args))
                return result.stdout
            account('disable','editor',ok=False)
            account('role','editor','intake',ok=False)
            contributor_password='fixture-contributor-12345'
            subprocess.run(['php',str(ROOT/'setup.php'),'--intake','collector'],env=env,input=contributor_password+'\n',text=True,check=True)
            listed=json.loads(account('list'))
            check(any(x['login']=='collector' and x['role']=='intake' for x in listed) and all(set(x)=={'login','enabled','role'} for x in listed),'Account list excludes credential data')
            status,html,_=req('GET','/');token=csrf(html)
            check(form('/',{'csrf':token,'action':'login','login':'collector','password':contributor_password})[0]==303,'Collector login')
            status,html,_=req('GET','/');token=csrf(html)
            check(status==200 and 'Передать материалы'.encode() in html and 'Входящие материалы'.encode() not in html and 'Тестовая запись'.encode() not in html,'Restricted screen')
            for path in ['/?'+k+'=1' for k in ('partners','tasks','work','places','health','quality','providers','plans','heritage','videos','compare','assistant','inbox','publish')]+['/?photo='+pid,'/?derivative='+pid,'/?media='+pid,'/'+partner_location,'/'+task_location]:
                check(req('GET',path)[0]==403,'Restricted GET: '+path)
            for action in ['state','edit-intake','catalog-refresh','partner-new','task-new','place-new','video-export','media-handoff','release-enqueue','quality-export']:
                check(form('/',{'csrf':token,'action':action,'id':pid})[0]==403,'Restricted POST: '+action)
            status,html,_=req('GET','/')
            collector_token=re.search(rb'name="submission_token" value="([a-f0-9]{32})"',html)[1].decode()
            check(form('/',{'csrf':token,'action':'add','submission_token':collector_token,'place_name':'Материал сборщика','note':'Тест ограниченного доступа','rights':'unknown'})[0]==303,'Collector intake')
            db=sqlite3.connect(data/'editor.sqlite')
            check(db.execute("SELECT COUNT(*) FROM inbox i JOIN editors e ON e.id=i.editor_id WHERE e.login='collector' AND i.place_name='Материал сборщика'").fetchone()[0]==1,'Collector intake attributed')
            db.close()
            account('disable','collector')
            check(req('GET','/')[0]==200 and 'Вход в редакцию'.encode() in req('GET','/')[1],'Disabled session denied')
            account('enable','collector')
            check('Вход в редакцию'.encode() in req('GET','/')[1],'Old session not revived after enabling')
            status,html,_=req('GET','/');token=csrf(html)
            check(form('/',{'csrf':token,'action':'login','login':'collector','password':contributor_password})[0]==303,'Collector re-login')
            account('revoke','collector')
            check('Вход в редакцию'.encode() in req('GET','/')[1],'Explicit revocation')
            account('disable','collector')
            subprocess.run(['php',str(ROOT/'setup.php'),'collector'],env=env,input=contributor_password+'-new\n',text=True,check=True)
            listed=json.loads(account('list'))
            check(any(x['login']=='collector' and x['role']=='intake' and not x['enabled'] for x in listed),'Reset preserves role and disabled state')
        finally:
            process.terminate();process.wait(timeout=10)
    # Rehearse a real cold backup and restoration, not just a synthetic schema.
    backup=root/'backup';restored=root/'restored'
    for action,src,dst in [('backup',data,backup),('restore',backup,restored)]:
        subprocess.run(['python3',str(ROOT/'maintenance.py'),action,str(src),str(dst),'--offline-confirm'],check=True)
    check(not list((restored/'sessions').iterdir()),'Restored sessions empty')
    check((restored/'photos'/pid).read_bytes()==raw,'Restored original byte-identical')
    check((restored/'editor.sqlite').read_bytes()==(data/'editor.sqlite').read_bytes(),'Database restored byte-identical')
    check((restored/'catalog.json').read_bytes()==(data/'catalog.json').read_bytes(),'Catalog cache restored')
    restored_env={**env,'PRIKHOPERYE_EDITOR_DATA':str(restored)}
    subprocess.run(['php',str(ROOT/'setup.php'),'--migrate-only'],env=restored_env,check=True)
    with (root/'restored-server.log').open('wb') as stream:
        process=subprocess.Popen(['php','-d','upload_max_filesize=15M','-d','post_max_size=70M','-d','memory_limit=384M','-S','127.0.0.1:'+str(port),'-t',str(ROOT/'public'),str(router)],env=restored_env,stdout=stream,stderr=stream)
        try:
            cookie=''
            for i in range(50):
                try:
                    status,html,_=req('GET','/');break
                except OSError:time.sleep(.1)
            else:raise AssertionError('Restored PHP did not start')
            check(status==200 and 'Вход в редакцию'.encode() in html,'Restored login page')
            token=csrf(html)
            check(form('/',{'csrf':token,'action':'login','login':'editor','password':password+'-new'})[0]==303,'Restored manager login')
            check(req('GET','/?photo='+pid)[1]==raw,'Restored original downloadable')
            check(req('GET','/?derivative='+pid)[1]==webp,'Restored derivative byte-identical')
            check(b'PRIVATE-CONTACT-FIXTURE' in req('GET','/'+partner_location)[1],'Restored partner data')
            check(tid.encode() in req('GET','/?tasks=1&owner=mine')[1],'Restored task assignment')
            check(did.encode() in req('GET','/?work=1')[1],'Restored draft')
            check(req('GET','/?staff=1')[0]==200,'Restored manager rights')
            db=sqlite3.connect(restored/'editor.sqlite')
            check(db.execute('PRAGMA integrity_check').fetchall()==[('ok',)],'Restored database integrity')
            check(not db.execute('PRAGMA foreign_key_check').fetchall(),'Restored relationships')
            db.close()
        finally:
            process.terminate();process.wait(timeout=10)
print('Editor HTTP intake, private media and restored real workspace: OK (loopback only, TLS not tested)')
