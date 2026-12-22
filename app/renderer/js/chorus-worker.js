import { chorusHints } from './chorus.js';
self.onmessage=({data})=>self.postMessage(chorusHints(data.samples));
