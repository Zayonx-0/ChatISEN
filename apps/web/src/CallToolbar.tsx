import React from 'react';
import type {CallMode} from './calls.js';

function CallIcon({mode}:{mode:CallMode}){
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {mode==='audio'
      ?<path d="M22 16.9v3a2 2 0 0 1-2.2 2 18 18 0 0 1-7.9-2.8 18 18 0 0 1-7-7A18 18 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.6 3a2 2 0 0 1-.5 2.1L8 10a14 14 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5l3 .6a2 2 0 0 1 1.7 2Z"/>
      :<><rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-4v12l-6-4"/></>}
  </svg>;
}

export function CallToolbar({group,busy,unavailable,onStart,onJoin,joinDisabled}:{
  group:boolean;busy:boolean;unavailable:boolean;onStart:(mode:CallMode)=>void;onJoin?:()=>void;joinDisabled:boolean;
}){
  const reason=group&&unavailable&&!onJoin?'Les appels de groupe ne sont pas activés sur ce serveur.':'';
  return <div className={group?'group-call-bar':'direct-call-bar'} role="group" aria-label={group?'Appels de groupe':'Appels directs'}>
    <div className="call-buttons" data-joinable={onJoin?true:undefined}>
      {(['audio','video'] as const).map(mode=>{
        const label=`${group?'Appel de groupe ·':'Appel'} ${mode==='video'?'vidéo':'audio'}`;
        return <button key={mode} type="button" className={group?'primary':undefined} aria-label={label}
          aria-describedby={reason?'group-call-unavailable':undefined} disabled={busy||Boolean(reason)||Boolean(onJoin)}
          onClick={()=>onStart(mode)}><CallIcon mode={mode}/>{label}</button>;
      })}
    </div>
    {group&&<div className="group-call-join">
      <span role="status">{onJoin?'Appel de groupe en cours':''}</span>
      {onJoin&&<button type="button" className="primary" aria-label="Rejoindre l’appel de groupe"
        disabled={joinDisabled} onClick={onJoin}>Rejoindre</button>}
    </div>}
    {reason&&<p id="group-call-unavailable" className="group-call-unavailable" role="status">{reason}</p>}
  </div>;
}
