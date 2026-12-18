import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

const src=readFileSync('src/lib/routeLine.ts','utf8').replace('(import.meta.env.VITE_GOOGLE_MAPS_KEY as string|undefined)','undefined').replace('||import.meta.env.DEV','');
const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {decodeLine,mapsReady,setMapKey,mapKey}=await import('data:text/javascript,'+encodeURIComponent(js));

test('road shapes decode the way Google documents them',()=>{
 assert.deepEqual(decodeLine('_p~iF~ps|U_ulLnnqC_mqNvxq`@'),[{lat:38.5,lng:-120.2},{lat:40.7,lng:-120.95},{lat:43.252,lng:-126.453}]);
 assert.deepEqual(decodeLine(''),[]);
 assert.equal(mapsReady(),false);
});

test('the map key comes from travel settings and junk is ignored',()=>{
 setMapKey('not a key');setMapKey(null);assert.equal(mapKey(),'');
 setMapKey('Abc_def-123456789012345');assert.equal(mapKey(),'Abc_def-123456789012345');assert.equal(mapsReady(),true);
});
