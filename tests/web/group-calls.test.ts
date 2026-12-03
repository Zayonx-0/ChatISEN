import test from 'node:test';
import assert from 'node:assert/strict';
import type {CallView} from '../../apps/web/src/calls.js';
import {groupCallToJoin,updateGroupCalls,type CallDto} from '../../apps/web/src/groupCalls.js';

const idle:CallView={phase:'idle',mode:'audio',topology:'p2p',initiator:false,muted:false,cameraOff:false,sharing:false};
const call:CallDto={id:'appel',conversationId:'groupe',initiatorId:'alice',topology:'sfu',mode:'video',state:'ringing'};

test('appel de groupe à rejoindre dans la conversation ouverte, de la sonnerie à la fin',()=>{
  const empty=new Map<string,CallDto>();
  assert.equal(groupCallToJoin(empty,'groupe',idle),undefined);
  const ringing=updateGroupCalls(empty,call);
  assert.equal(groupCallToJoin(ringing,'groupe',idle),call);
  assert.equal(groupCallToJoin(ringing,'autre groupe',idle),undefined);

  const incoming:CallView={...idle,phase:'incoming',callId:call.id,conversationId:call.conversationId,topology:'sfu'};
  assert.equal(groupCallToJoin(ringing,'groupe',incoming),call);
  const active=updateGroupCalls(ringing,{...call,state:'active'});
  assert.equal(groupCallToJoin(active,'groupe',idle)?.state,'active');
  for(const phase of ['outgoing','connecting','active'] as const){
    assert.equal(groupCallToJoin(active,'groupe',{...incoming,phase}),undefined);
  }
  assert.equal(groupCallToJoin(active,'groupe',idle)?.id,call.id);

  const ended=updateGroupCalls(active,{...call,state:'ended'});
  assert.equal(groupCallToJoin(ended,'groupe',idle),undefined);
});

test('reprise des appels de groupe avec un événement de fin reçu pendant la requête',()=>{
  const direct:CallDto={...call,id:'direct',topology:'p2p'};
  const ended:CallDto={...call,state:'ended'};
  const replacement:CallDto={...call,id:'nouvel appel'};
  const open=[direct,call,replacement,ended].reduce(updateGroupCalls,new Map<string,CallDto>());
  assert.deepEqual([...open.keys()],[replacement.id]);
  assert.equal(groupCallToJoin(open,'groupe',idle),replacement);
});
