import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWon, isLost } from './lead-classification';
import { responseMessage, failureMessage } from './feedback';

const active = {pipelineStatusId: 'configured', statusName: 'Requirement Analysis'};
test('configured status wins over both legacy terminal outcomes', () => {
  assert.equal(isWon({...active, outcome:'closed'}), false);
  assert.equal(isLost({...active, outcome:'lost'}), false);
  assert.equal(isLost({...active, statusIsLost:true, outcome:'closed'}), true);
  assert.equal(isWon({...active, statusIsWon:true, outcome:'lost'}), true);
});
test('absent or unresolved status keeps the Dashboard legacy fallback', () => {
  assert.ok(isWon({outcome:'closed'}));
  assert.ok(isLost({pipelineStatusId:'unresolved',statusName:null,outcome:'lost'}));
  assert.ok(!isLost({}) && !isWon({}));
});
test('permission errors do not mask in-use, expiry or connection failures', () => {
  assert.match(responseMessage(403,{message:'Permission denied: pipeline.delete'},'delete this stage'), /permission to delete this stage/);
  assert.equal(responseMessage(400,{error:'Status in use'}),'Status in use');
  assert.match(responseMessage(401,null),/sign in again/);
  assert.match(failureMessage(new TypeError('fetch failed')),/connect/);
  assert.doesNotMatch(responseMessage(500,{message:'SQL failure'}),/SQL/);
});
