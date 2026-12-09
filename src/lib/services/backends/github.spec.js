import { readable } from 'svelte/store';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fetchFileContents } from '$lib/services/backends/github';
import { sendRequest } from '$lib/services/utils/networking';

vi.stubGlobal('window', { setInterval, clearInterval });
vi.mock('@sveltia/utils/misc', () => ({ sleep: vi.fn(async () => undefined) }));
vi.mock('$lib/services/user', () => ({ user: readable({ token: 'test-token' }) }));
vi.mock('$lib/services/utils/networking', () => ({ sendRequest: vi.fn() }));

/**
 * Make a GraphQL response for the aliases in a query.
 * @param {string} query Query string.
 * @returns {{ data: { repository: Record<string, any> } }} Response.
 */
const respond = (query) => {
  /** @type {Record<string, any>} */
  const repository = {};

  [...query.matchAll(/content_(\d+):/g)].forEach(([, index]) => {
    repository[`content_${index}`] = { text: `text ${index}` };
  });

  [...query.matchAll(/commit_(\d+):/g)].forEach(([, index]) => {
    repository[`commit_${index}`] = {
      target: {
        history: {
          nodes: [
            {
              author: { name: 'Author', email: 'a@example.com', user: { id: 1, login: 'author' } },
              committedDate: '2026-01-01T00:00:00Z',
            },
          ],
        },
      },
    };
  });

  return { data: { repository } };
};

/**
 * Get the query strings that were sent.
 * @returns {string[]} Queries.
 */
const sentQueries = () =>
  vi.mocked(sendRequest).mock.calls.map(([, init]) => /** @type {any} */ (init).body.query);

describe('Test fetchFileContents()', () => {
  beforeEach(() => {
    vi.mocked(sendRequest).mockReset();
    vi.mocked(sendRequest).mockImplementation(async (_url, init) =>
      respond(/** @type {any} */ (init).body.query),
    );
  });

  test('Do not query assets', async () => {
    const files = /** @type {any[]} */ ([
      { type: 'asset', path: 'static/uploads/a.jpg', sha: 'a1', size: 10 },
      { type: 'entry', path: 'content/pages/b.md', sha: 'b1', size: 20 },
      { type: 'asset', path: 'static/uploads/c.jpg', sha: 'c1', size: 30 },
    ]);

    const result = await fetchFileContents(files);
    const queries = sentQueries();

    expect(queries).toHaveLength(1);
    expect(queries[0]).not.toContain('static/uploads');
    expect(result['static/uploads/a.jpg']).toEqual({ sha: 'a1', size: 10, meta: {} });
    expect(result['static/uploads/c.jpg']).toEqual({ sha: 'c1', size: 30, meta: {} });
    expect(result['content/pages/b.md'].text).toBe('text 1');
    expect(result['content/pages/b.md'].meta.commitAuthor?.login).toBe('author');
  });

  test('Send no query when there are only assets', async () => {
    const files = /** @type {any[]} */ ([
      { type: 'asset', path: 'static/uploads/a.jpg', sha: 'a1', size: 10 },
    ]);

    const result = await fetchFileContents(files);

    expect(sendRequest).not.toHaveBeenCalled();
    expect(result['static/uploads/a.jpg'].meta).toEqual({});
  });

  test('Send at most 50 entries in one query', async () => {
    const files = /** @type {any[]} */ (
      Array.from({ length: 120 }, (_, i) => ({
        type: 'entry',
        path: `content/pages/${i}.md`,
        sha: `sha${i}`,
        size: i,
      }))
    );

    const result = await fetchFileContents(files);
    const queries = sentQueries();

    expect(queries).toHaveLength(3);
    queries.forEach((query) => {
      expect([...query.matchAll(/commit_\d+:/g)].length).toBeLessThanOrEqual(50);
    });
    expect(result['content/pages/119.md'].text).toBe('text 119');
  });
});
