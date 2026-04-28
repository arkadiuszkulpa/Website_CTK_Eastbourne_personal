/**
 * Cloudflare Email Worker: parish-email-to-post
 *
 * Accepts inbound email at post@<parish-domain>, verifies the sender is on
 * the allow-list, converts the message into a Markdown post, and commits it
 * to the GitHub repo. Cloudflare Pages picks up the push and rebuilds.
 *
 * Required environment variables (configure in the Worker settings):
 *   GITHUB_TOKEN     - PAT with `repo` scope (mark as Secret)
 *   GITHUB_REPO      - "owner/repo", e.g. "arkadiuszkulpa/website_ctk_eastbourne"
 *   ALLOWED_SENDERS  - comma-separated list of allowed From addresses
 *   GITHUB_BRANCH    - optional, defaults to "main"
 */

export default {
  async email(message, env, _ctx) {
    const from = (message.from || '').toLowerCase();
    const subject = message.headers.get('subject') || 'Parish Update';

    const allowedSenders = (env.ALLOWED_SENDERS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (!allowedSenders.includes(from)) {
      console.log(`Rejected email from ${from} — not in allowed list`);
      return;
    }

    const rawBody = await new Response(message.raw).text();

    let body = rawBody;
    const textMatch = rawBody.match(
      /Content-Type: text\/plain[\s\S]*?\n\n([\s\S]*?)(?=--|\n\nContent-Type|$)/
    );
    if (textMatch) body = textMatch[1].trim();

    const newsletterTag = /\[newsletter\]/i.test(body) ? 'newsletter' : 'news';
    const cleanedBody = body.replace(/\[newsletter\]/gi, '').trim();

    const date = new Date();
    const dateStr = date.toISOString().split('T')[0];
    const slug = subject
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .slice(0, 50) || 'post';
    const filename = `${dateStr}-${slug}.md`;

    const frontmatter = [
      '---',
      `title: "${subject.replace(/"/g, '\\"')}"`,
      `date: "${date.toISOString()}"`,
      `tags: ["${newsletterTag}"]`,
      'status: published',
      '---',
      '',
    ].join('\n');

    const content = `${frontmatter}\n${cleanedBody}\n`;

    const repo = env.GITHUB_REPO;
    const branch = env.GITHUB_BRANCH || 'main';
    const githubPath = `src/content/posts/${filename}`;
    const encoded = btoa(unescape(encodeURIComponent(content)));

    const response = await fetch(
      `https://api.github.com/repos/${repo}/contents/${githubPath}`,
      {
        method: 'PUT',
        headers: {
          Authorization: `token ${env.GITHUB_TOKEN}`,
          'Content-Type': 'application/json',
          'User-Agent': 'parish-email-worker',
        },
        body: JSON.stringify({
          message: `New post via email: ${subject}`,
          content: encoded,
          branch,
        }),
      }
    );

    if (!response.ok) {
      const err = await response.text();
      console.error(`GitHub API error (${response.status}): ${err}`);
      return;
    }

    console.log(`Post created: ${filename}`);
  },
};
