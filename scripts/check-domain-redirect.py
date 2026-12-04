#!/usr/bin/env python3
"""Verify redirect headers without following them; explicitly select a real old origin or a loopback test."""
import argparse,http.client
from urllib.parse import urlsplit
OLD='prikhoperye.tosborisoglebsk.ru'
NEW='https://xn--e1aahydcee5b9d.xn--p1ai'
PATHS=['/','/mesta/bsk-museum/','/stati/changing-city/','/lyudi/','/sitemap.xml','/robots.txt','/media/photos/editor-fixture.webp','/?trip=a%2Cb&round=1','/stati/%D1%82%D0%B5%D1%81%D1%82/?q=%D1%82%20x','/foo%3Fbar?x=y','/a%23b','//evil.example/x?next=https%3A%2F%2Fevil.example','/missing-test-fixture/']
def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--base',required=True)
 p.add_argument('--status',required=True,type=int,choices=[301,302])
 a=p.parse_args();u=urlsplit(a.base)
 if u.hostname not in (OLD,'127.0.0.1','localhost') or u.scheme not in ('http','https') or u.username or u.password or u.path not in ('','/') or u.query or u.fragment:
  p.error('Only the old public origin or loopback is supported.')
 local=u.hostname in ('127.0.0.1','localhost')
 # On production do not send unusual paths or incorrect Host headers;
 # the web server/CDN may intentionally reject unusual paths before Apache.
 paths=PATHS if local else PATHS[:8]
 count=0
 checks=[(method,path,OLD,a.status,NEW+path) for path in paths for method in ('GET','HEAD')]
 if local:checks.extend([('GET','/','evil.example',404,None),('GET','/','admin.xn--e1aahydcee5b9d.xn--p1ai',404,None),('POST','/',OLD,405,None)])
 for method,path,host,status,location in checks:
  cls=http.client.HTTPSConnection if u.scheme=='https' else http.client.HTTPConnection
  c=cls(u.hostname,u.port,timeout=10)
  try:
   c.request(method,path,headers={'Host':host});r=c.getresponse()
   if (r.status,r.getheader('Location'))!=(status,location):raise SystemExit(f'{method} {path}: expected {status} {location}, received {r.status} {r.getheader("Location")}')
   if local and a.status==302 and r.getheader('Cache-Control')!='no-store':raise SystemExit('Missing pilot no-store header')
   r.read();count+=1
  finally:c.close()
 print(f'{count} redirect checks passed; destination availability not tested.')
if __name__=='__main__':main()
