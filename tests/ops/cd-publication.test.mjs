/** Publication des images, avec une doublure de docker. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {chmodSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const registry='registre.test/chatisen';
const digest=`${registry}/api@sha256:${'d'.repeat(64)}`;
const builtDigest=`${registry}/api@sha256:${'e'.repeat(64)}`;
const fake=`#!/usr/bin/env node
const fs=require('fs');const args=process.argv.slice(2);
fs.appendFileSync(process.env.FAKE_LOG,args.join(' ')+'\\n');
const calls=fs.readFileSync(process.env.FAKE_LOG,'utf8').split('\\n');
if(args[0]==='pull'&&!process.env.FAKE_EXISTS)process.exit(1);
if(args[0]==='inspect'){
  const built=calls.some(call=>call.startsWith('build '));
  process.stdout.write((built?'${builtDigest}':'${digest}')+'\\n');
}
if(args[0]==='build')process.stdout.write('sortie de construction\\n');
if(args[0]==='run'){
  const scans=calls.filter(call=>call.startsWith('run ')).length;
  if(process.env.FAKE_BLOCKED==='1'||(process.env.FAKE_BLOCKED==='first'&&scans===1))process.exit(1);
}
`;

function publish(environment={}){
  const directory=mkdtempSync(join(tmpdir(),'chatisen-publication-'));
  try{
    const log=join(directory,'appels');writeFileSync(log,'');
    writeFileSync(join(directory,'docker'),fake);chmodSync(join(directory,'docker'),0o755);
    const result=spawnSync('bash',[resolve('infra/gcp/cd/publish.sh'),'api','apps/api/Dockerfile'],{encoding:'utf8',timeout:30_000,
      env:{...process.env,PATH:`${directory}:${process.env.PATH}`,RUNNER_TEMP:directory,FAKE_LOG:log,REGISTRY:registry,RELEASE:'abc123',...environment}});
    return {...result,calls:readFileSync(log,'utf8').trim().split('\n')};
  }finally{rmSync(directory,{recursive:true,force:true});}
}
const tagOf=run=>run.calls[0].split(' ').at(-1);
const callsOf=(run,command)=>run.calls.filter(call=>call.startsWith(`${command} `));
const operationsOf=run=>run.calls.map(call=>call.split(' ',1)[0]);

test('image publication: new sources are built and pushed, only the digest is printed',()=>{
  const run=publish();
  assert.equal(run.status,0,run.stderr);assert.equal(run.stdout,`${builtDigest}\n`);
  assert.match(tagOf(run),new RegExp(`^${registry}/api:src-[0-9a-f]{40}$`));
  assert.ok(run.calls.some(call=>call.startsWith('build ')));assert.ok(run.calls.includes(`push --quiet ${tagOf(run)}`));
});

test('image publication: unchanged sources reuse the image, so the same digest is deployed',()=>{
  const run=publish({FAKE_EXISTS:'1'});
  assert.equal(run.status,0,run.stderr);assert.equal(run.stdout,`${digest}\n`);
  assert.ok(!run.calls.some(call=>call.startsWith('build ')));
  assert.ok(run.calls.includes(`push --quiet ${registry}/api:abc123`));
  assert.equal(tagOf(run),tagOf(publish({FAKE_EXISTS:'1',RELEASE:'def456'})),'the tag depends on the sources, not on the commit');
});

test('image publication: a rebuild can be forced',()=>{
  const run=publish({FAKE_EXISTS:'1',CHATISEN_REBUILD:'1'});
  assert.ok(run.calls.some(call=>call.startsWith('build ')));assert.ok(!run.calls.some(call=>call.startsWith('pull ')));
});

test('publication : Trivy contrôle les images construites et reprises avant tout push',()=>{
  for(const existing of ['','1']){
    const run=publish({FAKE_EXISTS:existing,CHATISEN_SCAN_IMAGES:'1'});
    assert.equal(run.status,0,run.stderr);assert.equal(run.stdout,(existing?digest:builtDigest)+'\n');
    const scan=run.calls.findIndex(call=>call.startsWith('run '));
    const push=run.calls.findIndex(call=>call.startsWith('push '));
    assert.ok(scan>=0&&scan<push);
    assert.match(run.calls[scan],/--severity HIGH,CRITICAL --ignore-unfixed --exit-code 1/);
    if(existing){
      assert.deepEqual(operationsOf(run),['pull','save','run','tag','push','inspect']);
      assert.deepEqual(callsOf(run,'push'),[`push --quiet ${registry}/api:abc123`]);
    }
  }
});

test('publication : une image reprise refusée est reconstruite, analysée et publiée',()=>{
  const run=publish({FAKE_EXISTS:'1',CHATISEN_SCAN_IMAGES:'1',FAKE_BLOCKED:'first'});
  const tag=tagOf(run);
  const release=`${registry}/api:abc123`;
  assert.equal(run.status,0,run.stderr);assert.equal(run.stdout,`${builtDigest}\n`);
  assert.match(run.stderr,/image reprise.*refusée.*reconstruite/);
  assert.deepEqual(operationsOf(run),['pull','save','run','build','save','run','push','tag','push','inspect']);
  assert.deepEqual(callsOf(run,'build'),[`build --pull --file apps/api/Dockerfile --tag ${tag} --tag ${release} .`]);
  assert.ok(callsOf(run,'save').every(call=>call.endsWith(` ${tag}`)));
  assert.deepEqual(callsOf(run,'push'),[`push --quiet ${tag}`,`push --quiet ${release}`]);
});

test('publication : un second refus interrompt la publication de l’image reprise',()=>{
  const run=publish({FAKE_EXISTS:'1',CHATISEN_SCAN_IMAGES:'1',FAKE_BLOCKED:'1'});
  assert.equal(run.status,1,run.stderr);assert.equal(run.stdout,'');
  assert.match(run.stderr,/image reconstruite.*refusée.*Publication interrompue/);
  assert.deepEqual(operationsOf(run),['pull','save','run','build','save','run']);
});

test('publication : une construction normale refusée interrompt la publication',()=>{
  const run=publish({CHATISEN_SCAN_IMAGES:'1',FAKE_BLOCKED:'1'});
  assert.equal(run.status,1,run.stderr);assert.equal(run.stdout,'');
  assert.deepEqual(operationsOf(run),['pull','build','save','run']);
});
