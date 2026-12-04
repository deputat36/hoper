// Deterministic lossless transport for the public home page.
export function serializePackedCatalog(catalog) {
  const dictionaryFields=['category','region','area','locality','precision','access'];
  const dictionarySet=new Set(dictionaryFields);
  const dictionary=[],strings=new Map(),shapes=[],shapeIds=new Map();
  const rows=catalog.places.map(place=>{
    const keys=Object.keys(place),signature=JSON.stringify(keys);
    if(!shapeIds.has(signature)){shapeIds.set(signature,shapes.length);shapes.push(keys);}
    return [shapeIds.get(signature),...keys.map(key=>{
      const value=place[key];
      if(!dictionarySet.has(key))return value;
      if(typeof value!=='string')throw new Error('Expected categorical string: '+key+' in '+place.id);
      if(!strings.has(value)){strings.set(value,dictionary.length);dictionary.push(value);}
      return strings.get(value);
    })];
  });
  const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
  const rest=Object.fromEntries(Object.entries(catalog).filter(([key])=>key!=='places'));
  return '// Generated lossless catalogue transport. Edit data/catalog.js, not this file.\n'+
    'const dictionary='+json(dictionary)+';\n'+
    'const categorical=new Set('+json(dictionaryFields)+');\n'+
    'const shapes='+json(shapes)+';\n'+
    'const rows='+json(rows)+';\n'+
    'const rest='+json(rest)+';\n'+
    'export default {...rest,places:rows.map(([shape,...values])=>Object.fromEntries(shapes[shape].map((key,i)=>[key,categorical.has(key)?dictionary[values[i]]:values[i]])))};\n';
}
