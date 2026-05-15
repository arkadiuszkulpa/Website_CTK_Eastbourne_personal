/**
 * CMS CRUD integration test — exercises client → auth-worker → GitHub.
 *
 * What this proves:
 *   - Editor can log in via the worker's JSON /auth endpoint.
 *   - The worker proxies GitHub Contents reads (file + directory listing).
 *   - The worker accepts Sveltia's createCommitOnBranch GraphQL mutation
 *     for both creates/updates AND deletions.
 *   - The worker enforces branch policy (writes to a non-allowed branch
 *     are rejected with the expected structured error).
 *   - The worker enforces repo scope (cross-repo paths are rejected).
 *
 * What this does NOT prove:
 *   - Sveltia's UI renders correctly (that's a separate UI-test concern).
 *   - Astro builds the post into a published page (build-time concern).
 *
 * The test always cleans up files it created on the dev branch.
 */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { WorkerClient, buildTestPostMarkdown, readEnv } from './helpers';

const env = readEnv();
const client = new WorkerClient(env);
const filesToCleanup: string[] = [];
const testPath = client.uniquePostPath();

beforeAll(async () => {
  await client.login();
});

afterAll(async () => {
  for (const path of filesToCleanup) {
    await client.deletePathBestEffort(path);
  }
});

describe('CMS CRUD via the auth worker (write target: ' + env.branch + ')', () => {
  test('READ — directory listing succeeds', async () => {
    const entries = await client.listDirectory('src/content/posts');
    expect(Array.isArray(entries)).toBe(true);
    // Should contain at least one file in any healthy state of the dev branch.
    expect(entries.length).toBeGreaterThan(0);
  });

  test('CREATE — new post lands on the dev branch', async () => {
    const initial = buildTestPostMarkdown('CI integration test', 'Initial body.');
    const result = await client.commit({
      additions: [{ path: testPath, contentsUtf8: initial }],
      message: '[skip ci] CRUD test — create',
    });
    filesToCleanup.push(testPath);
    expect(result.oid).toMatch(/^[a-f0-9]+$/);

    const stored = await client.readFile(testPath);
    expect(stored).not.toBeNull();
    expect(stored!.content).toBe(initial);
  });

  test('UPDATE — re-writing the same path replaces content', async () => {
    const updated = buildTestPostMarkdown('CI integration test (updated)', 'Updated body.');
    await client.commit({
      additions: [{ path: testPath, contentsUtf8: updated }],
      message: '[skip ci] CRUD test — update',
    });
    const stored = await client.readFile(testPath);
    expect(stored).not.toBeNull();
    expect(stored!.content).toBe(updated);
  });

  test('DELETE — file disappears from the branch', async () => {
    await client.commit({
      deletions: [{ path: testPath }],
      message: '[skip ci] CRUD test — delete',
    });
    // Successfully deleted — remove from cleanup list.
    filesToCleanup.length = 0;

    const stored = await client.readFile(testPath);
    expect(stored).toBeNull();
  });
});

describe('Worker security boundaries', () => {
  test('writing to main from the dev origin is rejected with branch_policy_violation', async () => {
    const headOid = await client.getHeadOid();
    const res = await fetch(`${env.workerUrl}/git/api/graphql`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Origin': env.origin,
        'Authorization': `token ${(client as unknown as { token: string }).token}`,
      },
      body: JSON.stringify({
        query: 'mutation { createCommitOnBranch }',
        variables: {
          input: {
            branch: { repositoryNameWithOwner: env.repo, branchName: 'main' },
            message: { headline: '[ci] policy probe — should be rejected' },
            fileChanges: { deletions: [] },
            expectedHeadOid: headOid,
          },
        },
      }),
    });
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('branch_policy_violation');
  });

  test('cross-repo path is rejected with path_outside_scope', async () => {
    const res = await fetch(
      `${env.workerUrl}/git/api/v3/repos/torvalds/linux/contents/README`,
      {
        headers: {
          'Origin': env.origin,
          'Authorization': `token ${(client as unknown as { token: string }).token}`,
        },
      }
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('path_outside_scope');
  });
});
