import assert from 'node:assert/strict';
import {publishedPlaceVideoCounts} from '../vk-videos.js';
const data={videos:[{published:true,placeIds:['p1','p1','p2'],routeIds:['r1']},{published:true,placeIds:['p1'],routeIds:[]},{published:false,placeIds:['p3']},{published:true,placeIds:[],routeIds:['r1']}]};
assert.deepEqual([...publishedPlaceVideoCounts(data)],[['p1',2],['p2',1]]);
assert.equal(publishedPlaceVideoCounts({videos:[]}).size,0);
console.log('Place video counts: direct published links only, deduplicated, no route inference.');
