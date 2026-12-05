import {test} from 'node:test';
import assert from 'node:assert/strict';
import {safeLink} from '../src/rich-description.mjs';
test('allow only explicit web and mail links',()=>{
 assert.equal(safeLink('https://example.com/path'),'https://example.com/path');
 assert.equal(safeLink('mailto:dm@example.com'),'mailto:dm@example.com');
 for(const url of ['javascript:alert(1)',' java\nscript:alert(1)','data:text/html,hi','//example.com','/relative','file:///tmp/x','https://user:pass@example.com','https://'])assert.equal(safeLink(url),'');
});
