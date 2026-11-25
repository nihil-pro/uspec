import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPrLink, detectProvider, parseRemoteUrl, resolveCommentsSource } from '../scripts/lib/hosting.mjs';

test('parseRemoteUrl handles https, ssh and scp-like forms', () => {
  assert.deepEqual(parseRemoteUrl('https://github.com/acme/specs.git'), { host: 'github.com', path: 'acme/specs' });
  assert.deepEqual(parseRemoteUrl('git@gitlab.example.com:group/sub/specs.git'), { host: 'gitlab.example.com', path: 'group/sub/specs' });
  assert.deepEqual(parseRemoteUrl('ssh://git@gitlab.example.com:2222/group/specs.git'), { host: 'gitlab.example.com', path: 'group/specs' });
  assert.deepEqual(parseRemoteUrl('https://user:token@gitlab.example.com/group/specs'), { host: 'gitlab.example.com', path: 'group/specs' });
  assert.equal(parseRemoteUrl('/local/path/remote.git'), null);
});

test('GitHub link', () => {
  const r = buildPrLink({ remoteUrl: 'git@github.com:acme/specs.git', source: 'spec/F-1', target: 'feature/F-1' });
  assert.equal(r.provider, 'github');
  assert.equal(r.url, 'https://github.com/acme/specs/compare/feature%2FF-1...spec%2FF-1?expand=1');
});

test('GitLab link', () => {
  const r = buildPrLink({ remoteUrl: 'https://gitlab.corp.local/team/specs.git', source: 'intent/P-1', target: 'master' });
  assert.equal(r.provider, 'gitlab');
  assert.equal(
    r.url,
    'https://gitlab.corp.local/team/specs/-/merge_requests/new?merge_request%5Bsource_branch%5D=intent%2FP-1&merge_request%5Btarget_branch%5D=master',
  );
});

test('configured template overrides detection and works for unknown hosts', () => {
  const r = buildPrLink({
    remoteUrl: 'git@git.example.org:a/b.git',
    source: 'spec/F-2',
    target: 'feature/F-2',
    template: '{web_url}/pulls/new?from={source}&to={target}',
  });
  assert.equal(r.url, 'https://git.example.org/a/b/pulls/new?from=spec%2FF-2&to=feature%2FF-2');
});

test('unknown host without a template yields a reason, not a guessed URL', () => {
  const r = buildPrLink({ remoteUrl: 'git@git.example.org:a/b.git', source: 's', target: 't' });
  assert.equal(r.url, null);
  assert.match(r.reason, /USPEC_PR_LINK_TEMPLATE/);
});

test('unparseable remote yields a reason', () => {
  const r = buildPrLink({ remoteUrl: '/tmp/remote.git', source: 's', target: 't' });
  assert.equal(r.url, null);
  assert.match(r.reason, /Cannot parse/);
});

test('detectProvider and comments source resolution', () => {
  assert.equal(detectProvider('github.com'), 'github');
  assert.equal(detectProvider('gitlab.corp.local'), 'gitlab');
  assert.equal(detectProvider('git.example.org'), null);
  assert.equal(resolveCommentsSource({ configured: 'auto', provider: 'github' }), 'gh');
  assert.equal(resolveCommentsSource({ configured: 'auto', provider: 'gitlab' }), 'glab');
  assert.equal(resolveCommentsSource({ configured: 'auto', provider: null }), null);
  assert.equal(resolveCommentsSource({ configured: 'mcp:x', provider: 'github' }), 'mcp:x');
});
