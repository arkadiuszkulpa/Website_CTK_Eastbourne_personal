/**
 * Unit + smoke tests for scripts/build-admin-config.mjs.
 *
 * Coverage:
 *   - resolveBuildPlan: mode resolution across local / local-worker / remote /
 *     inert, including auth-URL rewriting in local-worker mode.
 *   - renderConfig: per-mode YAML shape (local_backend omitted locally, site_url, backend
 *     fields), plus the collections block and the tag-widget fallback.
 *   - End-to-end: spawn the actual script with a fixture and parse its output,
 *     proving the wiring (file IO + flag handling) still works.
 *
 * No network. No live worker. Runs in CI on every PR — including from forks.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { load as parseYaml } from 'js-yaml';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderConfig, resolveBuildPlan } from '../scripts/build-admin-config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_PATH = path.join(__dirname, 'fixtures', 'myai4-site.json');
const SCRIPT_PATH = path.resolve(__dirname, '..', 'scripts', 'build-admin-config.mjs');
const execFileAsync = promisify(execFile);

interface Fixture {
  repo: string;
  siteUrl: string;
  auth: { baseUrl: string; authEndpoint: string; apiRoot: string };
  branchPolicy: Record<string, string>;
  content: { tagOptions: string[] };
}

type Plan =
  | {
      site: Fixture;
      mode: 'local' | 'local-worker' | 'remote' | 'inert';
      targetBranch: string;
      buildBranch: string;
    }
  | { error: string };

interface RenderArgs {
  site: Fixture;
  mode: 'local' | 'local-worker' | 'remote' | 'inert';
  targetBranch: string;
  buildBranch: string;
}

const typedResolveBuildPlan = resolveBuildPlan as (args: {
  site: Fixture;
  argv?: string[];
  ciBranch?: string;
  getCurrentGitBranch?: () => string | null;
  localWorkerUrl?: string;
}) => Plan;
const typedRenderConfig = renderConfig as (args: RenderArgs) => string;

// Shape of the parsed config.yml. Loosely typed — js-yaml returns `unknown`,
// and asserting deeply-nested shapes everywhere just adds noise.
interface ParsedConfig {
  local_backend?: boolean;
  backend: {
    name: string;
    repo: string;
    branch: string;
    base_url: string;
    auth_endpoint: string;
    api_root: string;
  };
  media_folder: string;
  public_folder: string;
  site_url: string;
  display_url: string;
  locale: string;
  publish_mode: string;
  collections: Array<{
    name: string;
    label: string;
    folder?: string;
    files?: Array<{ name: string; file: string; fields: unknown[] }>;
    fields?: Array<Record<string, unknown>>;
  }>;
}

function parseConfig(yaml: string): ParsedConfig {
  return parseYaml(yaml) as ParsedConfig;
}

let fixture: Fixture;
beforeAll(async () => {
  fixture = JSON.parse(await readFile(FIXTURE_PATH, 'utf8')) as Fixture;
});

describe('resolveBuildPlan', () => {
  it('--local with git branch dev → local mode targeting dev', () => {
    const plan = typedResolveBuildPlan({
      site: fixture,
      argv: ['node', 'script', '--local'],
      getCurrentGitBranch: () => 'dev',
    });
    expect(plan).toMatchObject({ mode: 'local', targetBranch: 'dev', buildBranch: 'dev' });
  });

  it('--local with branch not in policy → local mode falls back to main', () => {
    const plan = typedResolveBuildPlan({
      site: fixture,
      argv: ['node', 'script', '--local'],
      getCurrentGitBranch: () => 'feature/xyz',
    });
    expect(plan).toMatchObject({ mode: 'local', targetBranch: 'main', buildBranch: 'feature/xyz' });
  });

  it('--local with no detectable git branch → local mode targeting main', () => {
    const plan = typedResolveBuildPlan({
      site: fixture,
      argv: ['node', 'script', '--local'],
      getCurrentGitBranch: () => null,
    });
    expect(plan).toMatchObject({ mode: 'local', targetBranch: 'main', buildBranch: '' });
  });

  it('--local-worker rewrites auth to 127.0.0.1:8787 by default', () => {
    const plan = typedResolveBuildPlan({
      site: fixture,
      argv: ['node', 'script', '--local-worker'],
      getCurrentGitBranch: () => 'dev',
    });
    if ('error' in plan) throw new Error('expected success plan');
    expect(plan.mode).toBe('local-worker');
    expect(plan.targetBranch).toBe('dev');
    expect(plan.site.auth).toEqual({
      baseUrl: 'http://127.0.0.1:8787',
      authEndpoint: 'auth',
      apiRoot: 'http://127.0.0.1:8787/git/',
    });
  });

  it('--local-worker honours MYAI4_AUTH_LOCAL_URL override', () => {
    const plan = typedResolveBuildPlan({
      site: fixture,
      argv: ['node', 'script', '--local-worker'],
      getCurrentGitBranch: () => 'dev',
      localWorkerUrl: 'http://localhost:9999',
    });
    if ('error' in plan) throw new Error('expected success plan');
    expect(plan.site.auth.baseUrl).toBe('http://localhost:9999');
    expect(plan.site.auth.apiRoot).toBe('http://localhost:9999/git/');
  });

  it('--local-worker does not mutate the caller-supplied site object', () => {
    const beforeAuth = JSON.parse(JSON.stringify(fixture.auth));
    typedResolveBuildPlan({
      site: fixture,
      argv: ['node', 'script', '--local-worker'],
      getCurrentGitBranch: () => 'dev',
    });
    expect(fixture.auth).toEqual(beforeAuth);
  });

  it('CI with WORKERS_CI_BRANCH=main → remote mode targeting main', () => {
    const plan = typedResolveBuildPlan({
      site: fixture,
      argv: ['node', 'script'],
      ciBranch: 'main',
    });
    expect(plan).toMatchObject({ mode: 'remote', targetBranch: 'main', buildBranch: 'main' });
  });

  it('CI with WORKERS_CI_BRANCH=dev → remote mode targeting dev', () => {
    const plan = typedResolveBuildPlan({
      site: fixture,
      argv: ['node', 'script'],
      ciBranch: 'dev',
    });
    expect(plan).toMatchObject({ mode: 'remote', targetBranch: 'dev', buildBranch: 'dev' });
  });

  it('CI with branch outside branchPolicy → inert mode targeting main', () => {
    const plan = typedResolveBuildPlan({
      site: fixture,
      argv: ['node', 'script'],
      ciBranch: 'feature/xyz',
    });
    expect(plan).toMatchObject({
      mode: 'inert',
      targetBranch: 'main',
      buildBranch: 'feature/xyz',
    });
  });

  it('CI with no branch and no --local → returns an error', () => {
    const plan = typedResolveBuildPlan({
      site: fixture,
      argv: ['node', 'script'],
      ciBranch: '',
    });
    if (!('error' in plan)) throw new Error('expected error plan');
    expect(plan.error).toMatch(/no build branch detected/);
  });
});

describe('renderConfig — local mode', () => {
  let cfg: ParsedConfig;
  beforeAll(() => {
    cfg = parseConfig(
      typedRenderConfig({ site: fixture, mode: 'local', targetBranch: 'dev', buildBranch: 'dev' }),
    );
  });

  it('does not emit local_backend', () => {
    expect(cfg.local_backend).toBeUndefined();
  });

  it('uses localhost for site_url and display_url', () => {
    expect(cfg.site_url).toBe('http://localhost:4321');
    expect(cfg.display_url).toBe('http://localhost:4321');
  });

  it('keeps backend pointed at the configured (non-local) auth worker', () => {
    expect(cfg.backend.base_url).toBe(fixture.auth.baseUrl);
    expect(cfg.backend.api_root).toBe(fixture.auth.apiRoot);
    expect(cfg.backend.auth_endpoint).toBe(fixture.auth.authEndpoint);
  });

  it('sets backend.branch to the targetBranch', () => {
    expect(cfg.backend.branch).toBe('dev');
    expect(cfg.backend.repo).toBe(fixture.repo);
  });
});

describe('renderConfig — local-worker mode', () => {
  let cfg: ParsedConfig;
  beforeAll(() => {
    // local-worker mode rewrites site.auth in resolveBuildPlan; renderConfig
    // sees the post-rewrite site. Simulate that here.
    const rewritten: Fixture = {
      ...fixture,
      auth: {
        baseUrl: 'http://127.0.0.1:8787',
        authEndpoint: 'auth',
        apiRoot: 'http://127.0.0.1:8787/git/',
      },
    };
    cfg = parseConfig(
      typedRenderConfig({
        site: rewritten,
        mode: 'local-worker',
        targetBranch: 'dev',
        buildBranch: 'dev',
      }),
    );
  });

  it('does NOT emit local_backend (we want the auth worker exercised)', () => {
    expect(cfg.local_backend).toBeUndefined();
  });

  it('uses localhost for site_url', () => {
    expect(cfg.site_url).toBe('http://localhost:4321');
    expect(cfg.display_url).toBe('http://localhost:4321');
  });

  it('points backend at 127.0.0.1:8787', () => {
    expect(cfg.backend.base_url).toBe('http://127.0.0.1:8787');
    expect(cfg.backend.api_root).toBe('http://127.0.0.1:8787/git/');
  });
});

describe('renderConfig — remote mode', () => {
  let cfg: ParsedConfig;
  beforeAll(() => {
    cfg = parseConfig(
      typedRenderConfig({
        site: fixture,
        mode: 'remote',
        targetBranch: 'main',
        buildBranch: 'main',
      }),
    );
  });

  it('does not emit local_backend', () => {
    expect(cfg.local_backend).toBeUndefined();
  });

  it('uses the production siteUrl for site_url and display_url', () => {
    expect(cfg.site_url).toBe(fixture.siteUrl);
    expect(cfg.display_url).toBe(fixture.siteUrl);
  });

  it('targets the resolved branch with the production auth URLs', () => {
    expect(cfg.backend.branch).toBe('main');
    expect(cfg.backend.base_url).toBe(fixture.auth.baseUrl);
    expect(cfg.backend.api_root).toBe(fixture.auth.apiRoot);
  });
});

describe('renderConfig — inert mode', () => {
  it('targets main even when buildBranch is unrecognized', () => {
    const cfg = parseConfig(
      typedRenderConfig({
        site: fixture,
        mode: 'inert',
        targetBranch: 'main',
        buildBranch: 'feature/xyz',
      }),
    );
    expect(cfg.backend.branch).toBe('main');
    // Worker enforces this rejection at request time; the config is harmless.
    expect(cfg.local_backend).toBeUndefined();
  });
});

describe('renderConfig — collections', () => {
  it('emits homepage, site settings, and posts collections in that order', () => {
    const cfg = parseConfig(
      typedRenderConfig({
        site: fixture,
        mode: 'remote',
        targetBranch: 'main',
        buildBranch: 'main',
      }),
    );
    expect(cfg.collections).toHaveLength(3);
    expect(cfg.collections[0]).toMatchObject({ name: 'homepage', label: 'Homepage' });
    expect(cfg.collections[1]).toMatchObject({ name: 'siteSettings', label: 'Site Settings' });
    expect(cfg.collections[2]).toMatchObject({ name: 'posts', folder: 'src/content/posts' });
  });

  it('renders Tags as a select widget when tagOptions is non-empty', () => {
    const cfg = parseConfig(
      typedRenderConfig({
        site: fixture,
        mode: 'remote',
        targetBranch: 'main',
        buildBranch: 'main',
      }),
    );
    const posts = cfg.collections[2];
    const tagsField = posts.fields?.find((f) => f.name === 'tags');
    expect(tagsField).toBeDefined();
    expect(tagsField).toMatchObject({ widget: 'select', multiple: true, required: false });
    expect(tagsField?.options).toEqual(fixture.content.tagOptions);
  });

  it('falls back to a list widget when tagOptions is empty', () => {
    const empty: Fixture = { ...fixture, content: { tagOptions: [] } };
    const cfg = parseConfig(
      typedRenderConfig({
        site: empty,
        mode: 'remote',
        targetBranch: 'main',
        buildBranch: 'main',
      }),
    );
    const tagsField = cfg.collections[2].fields?.find((f) => f.name === 'tags');
    expect(tagsField?.widget).toBe('list');
    expect(tagsField?.options).toBeUndefined();
  });

  it('emits the status select with draft/published/archived', () => {
    const cfg = parseConfig(
      typedRenderConfig({
        site: fixture,
        mode: 'remote',
        targetBranch: 'main',
        buildBranch: 'main',
      }),
    );
    const statusField = cfg.collections[2].fields?.find((f) => f.name === 'status');
    expect(statusField).toMatchObject({ widget: 'select', default: 'published' });
    expect(statusField?.options).toEqual(['draft', 'published', 'archived']);
    expect(statusField?.hint).toBe(
      'Drafts are hidden. Published and archived non-newsletter posts are shown on the Latest page with pagination.',
    );
  });

  it('emits the homepage navbar logo file and groups file', () => {
    const cfg = parseConfig(
      typedRenderConfig({
        site: fixture,
        mode: 'remote',
        targetBranch: 'main',
        buildBranch: 'main',
      }),
    );
    const files = cfg.collections[0].files ?? [];
    expect(files).toHaveLength(2);
    const logoFile = files.find((f) => f.file === 'src/content/homepage/logo.json');
    expect(logoFile).toMatchObject({ name: 'logo', label: 'Navbar logos' });
    const logoLightField = (logoFile?.fields as Array<Record<string, unknown>>)?.find(
      (f) => f.name === 'logoLight',
    );
    expect(logoLightField).toMatchObject({ widget: 'image', name: 'logoLight' });

    const homepageIndex = files.find((f) => f.file === 'src/content/homepage/index.json');
    expect(homepageIndex).toMatchObject({ name: 'index', label: 'Homepage — groups' });
    const groupsField = (homepageIndex?.fields as Array<Record<string, unknown>>)?.find(
      (f) => f.name === 'groups',
    );
    expect(groupsField).toMatchObject({ name: 'groups', widget: 'list', required: false });
  });

  it('emits site settings file with postsPerPage number field', () => {
    const cfg = parseConfig(
      typedRenderConfig({
        site: fixture,
        mode: 'remote',
        targetBranch: 'main',
        buildBranch: 'main',
      }),
    );
    const settingsFile = cfg.collections[1].files?.[0];
    expect(settingsFile?.file).toBe('src/content/siteSettings/index.json');
    const postsPerPageField = (settingsFile?.fields as Array<Record<string, unknown>>)?.find(
      (f) => f.name === 'postsPerPage',
    );
    expect(postsPerPageField).toMatchObject({
      widget: 'number',
      value_type: 'int',
      min: 1,
      max: 20,
      default: 5,
    });
    expect(postsPerPageField?.hint).toBe(
      'Controls how many posts are shown per page on the Latest page. Admins can change this at any time.',
    );
  });
});

describe('script end-to-end', () => {
  let tmpDir: string;
  let tmpOut: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(path.join(tmpdir(), 'admin-config-test-'));
    tmpOut = path.join(tmpDir, 'config.yml');
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  // Pass a clean env so an inherited CF_PAGES_BRANCH/WORKERS_CI_BRANCH from
  // the host doesn't leak into the test.
  function spawnEnv(extra: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
    return {
      ...process.env,
      CF_PAGES_BRANCH: '',
      WORKERS_CI_BRANCH: '',
      MYAI4_AUTH_LOCAL_URL: '',
      MYAI4_SITE_CONFIG_PATH: FIXTURE_PATH,
      MYAI4_ADMIN_CONFIG_OUT_PATH: tmpOut,
      ...extra,
    };
  }

  it('CI build for branch=dev produces a remote-mode config targeting dev', async () => {
    await execFileAsync('node', [SCRIPT_PATH], {
      env: spawnEnv({ WORKERS_CI_BRANCH: 'dev' }),
    });
    const cfg = parseConfig(await readFile(tmpOut, 'utf8'));
    expect(cfg.local_backend).toBeUndefined();
    expect(cfg.backend.branch).toBe('dev');
    expect(cfg.backend.repo).toBe('TestOwner/test-site');
    expect(cfg.site_url).toBe('https://test-site.example');
  });

  it('CI build for an unrecognized branch produces an inert config targeting main', async () => {
    await execFileAsync('node', [SCRIPT_PATH], {
      env: spawnEnv({ WORKERS_CI_BRANCH: 'feature/xyz' }),
    });
    const cfg = parseConfig(await readFile(tmpOut, 'utf8'));
    expect(cfg.backend.branch).toBe('main');
  });

  it('--local-worker writes a config pointed at 127.0.0.1:8787', async () => {
    await execFileAsync('node', [SCRIPT_PATH, '--local-worker'], {
      env: spawnEnv({}),
    });
    const cfg = parseConfig(await readFile(tmpOut, 'utf8'));
    expect(cfg.backend.base_url).toBe('http://127.0.0.1:8787');
    expect(cfg.backend.api_root).toBe('http://127.0.0.1:8787/git/');
    expect(cfg.site_url).toBe('http://localhost:4321');
    // local-worker should NOT emit local_backend.
    expect(cfg.local_backend).toBeUndefined();
  });

  it('CI build with no branch env vars exits with a non-zero status', async () => {
    await expect(
      execFileAsync('node', [SCRIPT_PATH], { env: spawnEnv({}) }),
    ).rejects.toMatchObject({ code: 1 });
  });
});
