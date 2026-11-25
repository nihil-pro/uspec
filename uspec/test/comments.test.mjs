import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeGithub, normalizeGitlab } from '../scripts/lib/comments.mjs';

test('github: only unresolved threads, non-approving reviews and comments', () => {
  const data = {
    data: {
      repository: {
        pullRequest: {
          url: 'https://github.com/a/b/pull/1',
          reviewThreads: {
            nodes: [
              { isResolved: true, path: 'x', line: 1, comments: { nodes: [{ author: { login: 'a' }, body: 'old' }] } },
              {
                isResolved: false, isOutdated: false, path: 'features/F-1/spec.md', line: 12,
                comments: { nodes: [{ author: { login: 'bob' }, body: 'S-2 is a mechanism' }, { author: { login: 'me' }, body: 'why?' }] },
              },
              { isResolved: false, comments: { nodes: [] } },
            ],
          },
          reviews: { nodes: [{ author: { login: 'carol' }, state: 'APPROVED', body: 'lgtm' }, { author: { login: 'dan' }, state: 'CHANGES_REQUESTED', body: 'fix NFR' }, { author: { login: 'e' }, state: 'COMMENTED', body: '' }] },
          comments: { nodes: [{ author: { login: 'f' }, body: 'note' }, { author: { login: 'g' }, body: '  ' }] },
        },
      },
    },
  };
  const result = normalizeGithub(data);
  assert.equal(result.url, 'https://github.com/a/b/pull/1');
  assert.deepEqual(result.items.map((i) => [i.kind, i.author]), [['thread', 'bob'], ['review', 'dan'], ['comment', 'f']]);
  assert.equal(result.items[0].path, 'features/F-1/spec.md');
  assert.equal(result.items[0].replies.length, 1);
});

test('github: missing pull request yields no items', () => {
  assert.deepEqual(normalizeGithub({ data: { repository: { pullRequest: null } } }), { url: null, items: [] });
});

test('gitlab: resolved discussions and system notes are skipped', () => {
  const discussions = [
    { notes: [{ system: true, body: 'merged' }] },
    { notes: [{ resolvable: true, resolved: true, author: { username: 'a' }, body: 'done' }] },
    {
      notes: [
        { resolvable: true, resolved: false, author: { username: 'bob' }, body: 'fix S-3', position: { new_path: 'features/F-1/spec.md', new_line: 9 } },
        { author: { username: 'me' }, body: 'ok' },
      ],
    },
    { notes: [{ resolvable: false, author: { username: 'z' }, body: 'plain comment' }] },
  ];
  const { items } = normalizeGitlab(discussions);
  assert.equal(items.length, 2);
  assert.equal(items[0].kind, 'thread');
  assert.equal(items[0].path, 'features/F-1/spec.md');
  assert.equal(items[0].line, 9);
  assert.equal(items[0].replies.length, 1);
  assert.equal(items[1].kind, 'comment');
});
