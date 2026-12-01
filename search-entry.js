const link=document.getElementById('portal-search-link'),input=document.getElementById('hero-search');
if(link&&input)link.addEventListener('click',()=>{const q=input.value.trim();link.href='/poisk/'+(q?'?q='+encodeURIComponent(q):'');});
