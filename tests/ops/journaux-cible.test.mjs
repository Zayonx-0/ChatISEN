import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const monitoring=readFileSync('infra/gcp/monitoring.tf','utf8');

test('journaux cible : le filtre couvre exactement les quatre règles de transfert',()=>{
  const local=monitoring.match(/^\s*target_lb_logs\s*=\s*("(?:\\.|[^"\\])*")/m);
  assert.ok(local,'local.target_lb_logs');
  const expression=JSON.parse(local[1]).match(/resource\.labels\.forwarding_rule_name\s*=~\s*"([^"]+)"/);
  assert.ok(expression,'expression des noms de règles de transfert');
  assert.equal(expression[1],'^chatisen-(public-)?(http|https)$');

  const pattern=new RegExp(expression[1]);
  for(const name of ['chatisen-http','chatisen-https','chatisen-public-http','chatisen-public-https'])
    assert.ok(pattern.test(name),name);
  for(const name of ['chatisen-other-http','chatisen-publicx-https','xchatisen-http'])
    assert.ok(!pattern.test(name),name);
});

test('journaux cible : le sink et l’exclusion partagent le filtre du load balancer',()=>{
  const sink=monitoring.match(/^resource "google_logging_project_sink" "target" \{\n([\s\S]*?)^\}/m);
  const exclusion=monitoring.match(/^resource "google_logging_project_exclusion" "target_default" \{\n([\s\S]*?)^\}/m);
  assert.ok(sink,'sink régional');
  assert.ok(exclusion,'exclusion du bucket par défaut');
  assert.match(sink[1],/^\s*filter\s*=.*\$\{local\.target_lb_logs\} AND NOT httpRequest\.requestUrl =~ \\"\[\?\]\\"/m);
  assert.match(exclusion[1],/^\s*filter\s*=.*\$\{local\.target_lb_logs\}/m);
});
