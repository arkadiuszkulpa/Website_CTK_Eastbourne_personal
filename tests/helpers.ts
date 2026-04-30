/**
 * Tiny client for the MyAI4 auth worker, replicating exactly the calls
 * Sveltia makes during a CRUD lifecycle. No Sveltia or Astro code is
 * loaded — this is a pure HTTP harness so the integration test stays
 * focused on the auth-worker → GitHub plumbing, not on CMS UI behaviour.
 */

const TEST_FILES_PATH_PREFIX = 'src/content/posts/';

export interface TestEnv {
  workerUrl: string;          // e.g. https://myai4-auth-worker.<acct>.workers.dev
  email: string;
  password: string;
  projectId: string;          // value of `site_id` in the JSON /auth body
  repo: string;               // 'owner/repo'
  branch: string;             // 'dev'
  origin: string;             // 'https://dev-parish-website.<acct>.workers.dev'
}

export function readEnv(): TestEnv {
  const required = (name: string): string => {
    const v = process.env[name];
    if (!v) throw new Error(`Missing required env var: ${name}`);
    return v;
  };
  return {
    workerUrl: required('WORKER_URL').replace(/\/$/, ''),
    email: required('TEST_USER_EMAIL'),
    password: required('TEST_USER_PASSWORD'),
    projectId: required('TEST_PROJECT_ID'),
    repo: required('TEST_REPO'),
    branch: process.env.TEST_BRANCH ?? 'dev',
    origin: required('TEST_ORIGIN'),
  };
}

export class WorkerClient {
  private token: string | null = null;

  constructor(public readonly env: TestEnv) {}

  async login(): Promise<void> {
    const res = await fetch(`${this.env.workerUrl}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: this.env.email,
        password: this.env.password,
        site_id: this.env.projectId,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Login failed (${res.status}): ${body}`);
    }
    const data = (await res.json()) as { token: string };
    this.token = data.token;
  }

  private authHeaders(): Record<string, string> {
    if (!this.token) throw new Error('Not logged in');
    return {
      'Authorization': `token ${this.token}`,
      'Origin': this.env.origin,
    };
  }

  /** GET the head commit SHA of the test branch — needed for createCommitOnBranch. */
  async getHeadOid(): Promise<string> {
    const res = await fetch(
      `${this.env.workerUrl}/git/api/v3/repos/${this.env.repo}/branches/${this.env.branch}`,
      { headers: this.authHeaders() }
    );
    if (!res.ok) {
      throw new Error(`Failed to fetch branch head (${res.status}): ${await res.text()}`);
    }
    const data = (await res.json()) as { commit: { sha: string } };
    return data.commit.sha;
  }

  /**
   * Read a file's contents from the test branch. Returns null on 404.
   * Decoded UTF-8 content + sha (sha is needed for replace operations
   * via the REST contents API, though we use GraphQL for writes).
   */
  async readFile(
    path: string
  ): Promise<{ content: string; sha: string } | null> {
    const res = await fetch(
      `${this.env.workerUrl}/git/api/v3/repos/${this.env.repo}/contents/${path}?ref=${this.env.branch}`,
      { headers: this.authHeaders() }
    );
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`readFile failed (${res.status}): ${await res.text()}`);
    }
    const data = (await res.json()) as { content: string; sha: string };
    const decoded = Buffer.from(data.content, 'base64').toString('utf8');
    return { content: decoded, sha: data.sha };
  }

  /** List entries in a directory on the test branch. */
  async listDirectory(path: string): Promise<{ path: string }[]> {
    const res = await fetch(
      `${this.env.workerUrl}/git/api/v3/repos/${this.env.repo}/contents/${path}?ref=${this.env.branch}`,
      { headers: this.authHeaders() }
    );
    if (!res.ok) {
      throw new Error(`listDirectory failed (${res.status}): ${await res.text()}`);
    }
    return (await res.json()) as { path: string }[];
  }

  /**
   * Create or update a file via the same GraphQL mutation Sveltia uses
   * (`createCommitOnBranch`). For deletes, pass deletions instead.
   */
  async commit(opts: {
    additions?: { path: string; contentsUtf8: string }[];
    deletions?: { path: string }[];
    message: string;
  }): Promise<{ oid: string }> {
    const headOid = await this.getHeadOid();
    const fileChanges: { additions?: { path: string; contents: string }[]; deletions?: { path: string }[] } = {};
    if (opts.additions?.length) {
      fileChanges.additions = opts.additions.map((a) => ({
        path: a.path,
        contents: Buffer.from(a.contentsUtf8, 'utf8').toString('base64'),
      }));
    }
    if (opts.deletions?.length) {
      fileChanges.deletions = opts.deletions;
    }

    const res = await fetch(`${this.env.workerUrl}/git/api/graphql`, {
      method: 'POST',
      headers: {
        ...this.authHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: `mutation Commit($input: CreateCommitOnBranchInput!) {
          createCommitOnBranch(input: $input) {
            commit { oid }
          }
        }`,
        variables: {
          input: {
            branch: {
              repositoryNameWithOwner: this.env.repo,
              branchName: this.env.branch,
            },
            message: { headline: opts.message },
            fileChanges,
            expectedHeadOid: headOid,
          },
        },
      }),
    });

    const json = (await res.json()) as
      | { data: { createCommitOnBranch: { commit: { oid: string } } } }
      | { errors: unknown[] };
    if ('errors' in json) {
      throw new Error(`commit failed: ${JSON.stringify(json.errors)}`);
    }
    return { oid: json.data.createCommitOnBranch.commit.oid };
  }

  /** Convenience for the cleanup hook. Tries to delete; ignores 'already gone'. */
  async deletePathBestEffort(path: string, message = `[skip ci] cleanup ${path}`): Promise<void> {
    try {
      await this.commit({ deletions: [{ path }], message });
    } catch (err) {
      // GitHub returns an error if the file is already absent (commit
      // produces no diff). That's the post-cleanup state we want, so swallow.
      const msg = String(err);
      if (!msg.includes('No file changes') && !msg.includes('does not exist')) {
        // Re-throw genuine failures so the test reports them.
        throw err;
      }
    }
  }

  /** Generate a unique throwaway path under src/content/posts/. */
  uniquePostPath(prefix = 'ci-test'): string {
    const slug = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    return `${TEST_FILES_PATH_PREFIX}${slug}.md`;
  }
}

export function buildTestPostMarkdown(title: string, body: string): string {
  return [
    '---',
    `title: ${title}`,
    'date: 2026-04-30T00:00:00Z',
    'tags: []',
    "summary: ''",
    'status: draft',
    '---',
    '',
    body,
    '',
  ].join('\n');
}
