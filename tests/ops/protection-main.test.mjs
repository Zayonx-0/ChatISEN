import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {chmodSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const repository='equipe/chatisen';
const endpoint=`repos/${repository}/branches/main/protection`;
const contexts=['Contrats, sécurité, builds et tests','Images — construction, analyse et démarrage'];
const fake=`#!/usr/bin/env node
const fs=require('node:fs'),args=process.argv.slice(2);
const input=args.includes('--input')?fs.readFileSync(0,'utf8'):'';
fs.appendFileSync(process.env.FAKE_LOG,JSON.stringify({args,input})+'\\n');
if(args.includes('GET')){
  if(process.env.FAKE_ABSENT==='1'){
    process.stderr.write('gh: Branch not protected (HTTP 404)\\n');
    process.exit(1);
  }
  process.stdout.write(process.env.FAKE_RESPONSE);
}
`;

function protection(){
  return {
    required_status_checks:{strict:false,contexts:[...contexts].reverse()},
    enforce_admins:{enabled:true},
    required_pull_request_reviews:{
      required_approving_review_count:0,dismiss_stale_reviews:false,require_code_owner_reviews:false,
    },
    required_linear_history:{enabled:false},
    allow_force_pushes:{enabled:false},
    allow_deletions:{enabled:false},
    required_conversation_resolution:{enabled:false},
  };
}

function scenario({args=[repository,'--verifier'],response=protection(),absent=false}={}){
  const directory=mkdtempSync(join(tmpdir(),'chatisen-protection-'));
  try{
    const log=join(directory,'appels');writeFileSync(log,'');
    const gh=join(directory,'gh');writeFileSync(gh,fake);chmodSync(gh,0o755);
    const result=spawnSync('bash',[resolve('infra/github/proteger-main.sh'),...args],{encoding:'utf8',timeout:10_000,
      env:{...process.env,PATH:`${directory}:${process.env.PATH}`,FAKE_LOG:log,
        FAKE_RESPONSE:JSON.stringify(response),FAKE_ABSENT:absent?'1':'0'}});
    return {...result,calls:readFileSync(log,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line))};
  }finally{rmSync(directory,{recursive:true,force:true});}
}

test('protection de main : une seule requête PUT avec la configuration exacte',()=>{
  const run=scenario({args:[repository]});
  assert.equal(run.status,0,run.stderr);
  assert.equal(run.calls.length,1);
  assert.deepEqual(run.calls[0].args,['api','-X','PUT',endpoint,'--input','-']);
  assert.deepEqual(JSON.parse(run.calls[0].input),{
    required_status_checks:{strict:false,contexts},
    enforce_admins:true,
    required_pull_request_reviews:{
      required_approving_review_count:0,dismiss_stale_reviews:false,require_code_owner_reviews:false,
    },
    restrictions:null,
    required_linear_history:false,
    allow_force_pushes:false,
    allow_deletions:false,
    required_conversation_resolution:false,
  });
});

test('protection de main : une protection conforme est vérifiée en lecture seule',()=>{
  const run=scenario();
  assert.equal(run.status,0,run.stderr);
  assert.match(run.stdout,/conforme/);
  assert.deepEqual(run.calls,[{args:['api','-X','GET',endpoint],input:''}]);
});

test('protection de main : une protection absente est refusée',()=>{
  const run=scenario({absent:true});
  assert.equal(run.status,1);
  assert.match(run.stderr,/Impossible de lire la protection de main/);
  assert.deepEqual(run.calls,[{args:['api','-X','GET',endpoint],input:''}]);
});

test('protection de main : les réglages absents ou différents sont refusés',()=>{
  for(const [name,value] of [
    ['required_status_checks',{strict:false,contexts:[contexts[0]]}],
    ['required_status_checks',{strict:true,contexts}],
    ['required_pull_request_reviews',undefined],
    ['required_pull_request_reviews',{...protection().required_pull_request_reviews,required_approving_review_count:1}],
    ['enforce_admins',{enabled:false}],
    ['allow_force_pushes',{enabled:true}],
    ['allow_deletions',undefined],
  ]){
    const run=scenario({response:{...protection(),[name]:value}});
    assert.equal(run.status,1,name);
    assert.match(run.stderr,/La protection de main diffère/);
    assert.deepEqual(run.calls,[{args:['api','-X','GET',endpoint],input:''}]);
  }
});

test('protection de main : un dépôt mal formé est refusé avant tout appel',()=>{
  for(const name of ['chatisen','equipe/chatisen/main','equipe/','equipe/..','equipe/chat isen']){
    const run=scenario({args:[name]});
    assert.equal(run.status,2,name);
    assert.match(run.stderr,/propriétaire\/dépôt/);
    assert.deepEqual(run.calls,[]);
  }
});
