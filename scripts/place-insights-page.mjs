import { renderPlaceInsights } from '../place-insights.js';
export function patchPlaceInsightsPage(html, place, options = {}) {
  const block = renderPlaceInsights(place, options);
  const section = /<!-- place-insights:start -->[\s\S]*?<!-- place-insights:end -->\n?/;
  const marker = '<!-- place-sections:end -->';
  const nav = /<!-- place-sections:start -->[\s\S]*?<!-- place-sections:end -->/;
  const link = '<a href="#insights-h">Условия и удобства</a>';
  const generated = block ? '<!-- place-insights:start -->\n'+block+'\n<!-- place-insights:end -->\n' : '';
  if (section.test(html)) html = html.replace(section,()=>generated);
  else if (block) {
    if (!html.includes(marker)) throw Error('Missing place navigation: '+place.id);
    html = html.replace(marker+'\n',()=>marker+'\n'+generated);
  }
  if (nav.test(html)) html = html.replace(nav, part=>{
    const clean = part.replace(link,'');
    return block ? clean.replace('</nav>',link+'</nav>') : clean;
  });
  if (block) html = html.replace(/src="\/guide-actions\.js(?:\?[^"]*)?"/,'src="/guide-actions.js?v=insights-v1"')
      .replace(/href="\/style\.css(?:\?[^"]*)?"/,'href="/style.css?v=insights-v1"');
  return html;
}
