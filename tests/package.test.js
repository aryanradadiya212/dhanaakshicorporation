import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nodeFileTrace } from '@vercel/nft';

test('Node deployment tracing retains the protected Admin assets and site content',async()=>{
  const {fileList,warnings}=await nodeFileTrace(['app.js']);
  for(const file of ['app.js','cms/admin.html','cms/admin.css','cms/admin.js','content/site-content.json','content/locations-research.json','content/civil-artwork.json']){
    assert.ok(fileList.has(file),'Missing from server bundle: '+file);
  }
  assert.ok([...warnings].every(w=>!/cms\/|content\//.test(w.message)),[...warnings].map(w=>w.message).join('\n'));
});
