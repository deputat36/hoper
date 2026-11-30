import {matchesLibraryRow} from './video-library.js';
import {installVkVideoPlayers} from './vk-videos.js?v=authors-1';
installVkVideoPlayers(document);
const form=document.getElementById('video-filters');
if(form){
  const cards=[...document.querySelectorAll('[data-video-facets]')].map(node=>({node,facets:JSON.parse(node.dataset.videoFacets),playButton:node.querySelector('[data-vk-video-play]')?.cloneNode(true)}));
  const keys={q:'video-query',author:'video-author',region:'video-region',locality:'video-locality',theme:'video-theme'};
  const controls=Object.fromEntries(Object.entries(keys).map(([k,id])=>[k,document.getElementById(id)]));
  const params=new URLSearchParams(location.search);
  for(const [k,control] of Object.entries(controls)){
    const value=params.get(k)||'';
    if(control.tagName!=='SELECT'||[...control.options].some(o=>o.value===value))control.value=value;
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
  form.addEventListener('input',update);form.addEventListener('change',update);
  form.addEventListener('submit',e=>e.preventDefault());
  form.addEventListener('reset',()=>queueMicrotask(update));
  form.hidden=false;update();
}
