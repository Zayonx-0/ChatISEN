import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workflows = ['.github/workflows/r01.yml', '.github/workflows/images.yml'].map(path => readFileSync(path, 'utf8'));

test('CI : l’audit des dépendances peut réellement échouer', () => {
  for (const workflow of workflows) {
    const audits = workflow.split('\n').filter(line => line.includes('pnpm audit'));
    assert.deepEqual(audits.map(line => line.trim()), ['run: pnpm audit --audit-level high']);
    // Avec pnpm 10, ces options font réussir l'audit même avec des failles corrigeables.
    assert.doesNotMatch(workflow, /--ignore-unfixable|--ignore-registry-errors|continue-on-error/);
  }
});

test('CI : actions et image de scan figées par leur empreinte', () => {
  for (const workflow of workflows) {
    for (const [, action] of workflow.matchAll(/uses:\s+(\S+)/g)) {
      if (!action.startsWith('./')) assert.match(action, /@[0-9a-f]{40}$/, action);
    }
  }
  for (const source of [workflows[0], readFileSync('infra/gcp/cd/scan.sh', 'utf8')]) {
    assert.match(source, /aquasec\/trivy:[\d.]+@sha256:[0-9a-f]{64} /);
  }
});

test('CI : chaque pull request construit et analyse les images avant la fusion', () => {
  const ci = workflows[0];
  assert.match(ci, /pull_request:/);
  assert.match(ci, /docker build --pull --file apps\/api\/Dockerfile/);
  assert.match(ci, /docker build --pull --file infra\/gcp\/edge\/Dockerfile/);
  assert.equal(ci.match(/bash infra\/gcp\/cd\/scan\.sh/g)?.length, 2);
});

test('CD : le workflow active l’analyse des images à publier', () => {
  assert.match(workflows[1], /CHATISEN_SCAN_IMAGES: '1'[\s\S]*bash infra\/gcp\/cd\/publish\.sh/);
});

test('CD : le déploiement garde la lecture du registre quand son écriture est retirée', () => {
  const script = readFileSync('infra/gcp/cd/wif.sh', 'utf8');
  const finalize = script.slice(script.indexOf('  finalize)'), script.indexOf('  rollback)'));
  const read = finalize.search(/add-iam-policy-binding chatisen[^\n]*\\\n\s+--role="\$READER" --member="serviceAccount:\$DEPLOY"/);
  const removal = finalize.indexOf('remove-iam-policy-binding');
  assert.ok(read >= 0 && removal > read, 'la lecture doit être posée avant tout retrait');
});
