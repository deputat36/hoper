import {matchesLibraryRow} from './video-library.js';
import {installVkVideoPlayers} from './vk-videos.js?v=authors-1';
installVkVideoPlayers(document);
const form=document.getElementById('video-filters');
if(form){
  const cards=[...document.querySelectorAll('[data-video-facets]')].map(node=>({node,facets:JSON.parse(node.dataset.videoFacets),playButton:node.querySelector('[data-vk-video-play]')?.cloneNode(true)}));
  const keys={q:'video-query',author:'video-author',region:'video-region',locality:'video-locality',theme:'video-theme'};
  const controls=Object.fromEntries(Object.entries(keys).map(([k,id])=>[k,document.getElementById(id)]));
  function read(){
    const params=new URLSearchParams(location.search);
    for(const [k,control] of Object.entries(controls)){
      const value=params.get(k)||'';
      control.value=control.tagName!=='SELECT'||[...control.options].some(o=>o.value===value)?value:'';
    }
  }
  function sync(){
    const url=new URL(location.href);
    for(const [k,control] of Object.entries(controls)){
      const value=control.value.trim();
      if(value)url.searchParams.set(k,value);else url.searchParams.delete(k);
    }
    if(url.href!==location.href)history.replaceState(history.state,'',url);
    update();
  }
  function update(){
    const filters=Object.fromEntries(Object.entries(controls).map(([k,control])=>[k,control.value]));
    let count=0;
    for(const {node,facets,playButton} of cards){node.hidden=!matchesLibraryRow(facets,filters);if(!node.hidden)count++;else{
      // Stop an actively loaded player when its card is hidden.
      const iframe=node.querySelector('iframe');
      if(iframe&&playButton){const stage=iframe.parentElement;stage.replaceChildren(playButton.cloneNode(true));stage.classList.remove('is-playing');const card=node.querySelector('[data-vk-video-card]');if(card)delete card.dataset.loaded;}
    }}
    document.getElementById('video-count').textContent='Видео: '+count+' из '+cards.length;
    document.getElementById('video-no-results').hidden=count!==0;
  }
  form.addEventListener('input',sync);form.addEventListener('change',sync);
  form.addEventListener('submit',e=>{e.preventDefault();sync();});
  form.addEventListener('reset',e=>{
    e.preventDefault();
    for(const control of Object.values(controls))control.value='';
    sync();
  });
  window.addEventListener('popstate',()=>{read();update();});
  read();form.hidden=false;update();
}
