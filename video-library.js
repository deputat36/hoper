// Public model: no draft records, editorial notes or raw catalogue in the browser.
const categories={nature:'Природа',museums:'Музеи',history:'История',culture:'Культура',leisure:'Досуг',stay:'Проживание'};
const unique=values=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'));
export const normalizeVideoQuery=value=>String(value??'').toLocaleLowerCase('ru').replaceAll('ё','е').replace(/[^a-zа-я0-9]+/g,' ').trim();
export function libraryRows(data,catalog){
  const places=new Map(catalog.places.map(p=>[p.id,p])),routes=new Map(catalog.routes.map(r=>[r.id,r]));
  return data.videos.filter(v=>v.published===true).sort((a,b)=>a.order-b.order||a.title.localeCompare(b.title,'ru')).map(video=>{
    const author=data.contributors[video.contributorId];
    const linkedPlaces=video.placeIds.map(id=>places.get(id)).filter(Boolean);
    const linkedRoutes=video.routeIds.map(id=>routes.get(id)).filter(Boolean);
    // Route geography is contextual, not a claim that every stop is filmed.
    const territory=[...linkedPlaces,...linkedRoutes.flatMap(r=>r.stops.map(id=>places.get(id)).filter(Boolean))];
    const facets={
      author:video.contributorId,
      regions:unique(territory.map(p=>p.region)),
      localities:unique(territory.map(p=>p.locality&&p.region?p.locality+' · '+p.region:p.locality)),
      themes:unique(linkedPlaces.map(p=>categories[p.category])),
      search:normalizeVideoQuery([video.title,video.description,author.name,author.projectName,...linkedPlaces.flatMap(p=>[p.name,p.locality,p.area,p.region,...(p.aliases||[])]),...linkedRoutes.flatMap(r=>[r.name,r.area]),...territory.flatMap(p=>[p.locality,p.region])].join(' '))
    };
    return {video,author,linkedPlaces,linkedRoutes,facets};
  });
}
export function matchesLibraryRow(facets,filters={}){
  const terms=normalizeVideoQuery(filters.q).split(' ').filter(Boolean);
  return terms.every(t=>facets.search.includes(t))&&(!filters.author||facets.author===filters.author)&&(!filters.region||facets.regions.includes(filters.region))&&(!filters.locality||facets.localities.includes(filters.locality))&&(!filters.theme||facets.themes.includes(filters.theme));
}
export function libraryOptions(rows){
  const authors=new Map(rows.map(r=>[r.facets.author,r.author.name+(r.author.projectName?' · '+r.author.projectName:'')]));
  return {authors:[...authors].sort((a,b)=>a[1].localeCompare(b[1],'ru')),regions:unique(rows.flatMap(r=>r.facets.regions)),localities:unique(rows.flatMap(r=>r.facets.localities)),themes:unique(rows.flatMap(r=>r.facets.themes))};
}
