import assert from 'node:assert/strict';
import counts from '../data/place-video-counts.js';
import data from '../data/videos.js';
import {publishedPlaceVideoCounts} from '../vk-videos.js';
assert.deepEqual(counts,Object.fromEntries(publishedPlaceVideoCounts(data)));
console.log('Public compact video count index equals published catalogue links');
