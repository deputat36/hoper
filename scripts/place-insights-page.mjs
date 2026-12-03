import { renderPlaceInsights } from '../place-insights.js';

// Static output is a reproducible snapshot of committed source dates, not the build clock.
export function snapshotDate(sources) {
  const dates = Object.values(sources).map(source => source.checked).filter(date => {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const time = Date.parse(date + 'T00:00:00Z');
    return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === date;
  }).sort();
  if (!dates.length) throw Error('Cannot generate editorial snapshot without dated sources');
  return dates.at(-1);
}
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
  const version = block.includes('class="insight-condition"') ? 'feature-condition-1' : 'insights-v1';
  if (block) html = html.replace(/src="\/guide-actions\.js(?:\?[^"]*)?"/,'src="/guide-actions.js?v='+version+'"')
      .replace(/href="\/style\.css(?:\?[^"]*)?"/,'href="/style.css?v='+version+'"');
  return html;
}
