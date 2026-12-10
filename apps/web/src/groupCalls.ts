import type {CallMode,CallView,Topology} from './calls.js';

export type CallDto={id:string;conversationId:string;initiatorId:string;mode:CallMode;topology:Topology;state:'ringing'|'active'|'ended'};

export function updateGroupCalls(calls:ReadonlyMap<string,CallDto>,call:CallDto){
  if(call.topology!=='sfu'||(call.state==='ended'&&!calls.has(call.id)))return calls;
  const next=new Map(calls);
  if(call.state==='ended')next.delete(call.id);
  else next.set(call.id,call);
  return next;
}

export function groupCallToJoin(calls:ReadonlyMap<string,CallDto>,conversationId:string,view:CallView){
  if(view.topology==='sfu'&&view.conversationId===conversationId&&view.phase!=='incoming'&&view.phase!=='idle')return;
  // Un appel qui sonne est déjà ouvert et peut être rejoint.
  return Array.from(calls.values()).find(call=>call.conversationId===conversationId);
}
