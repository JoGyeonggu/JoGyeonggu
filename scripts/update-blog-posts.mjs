// Rewrites the "최근 글" list in README.md from the blog's RSS feed.
// Run by .github/workflows/blog-posts.yml; also works locally with `node scripts/update-blog-posts.mjs`.
import { readFile, writeFile } from 'node:fs/promises';

const FEED_URL = 'https://gyeonggu.dev/rss.xml';
const README = new URL('../README.md', import.meta.url);
const LIMIT = 5;
const START = '<!-- BLOG-POST-LIST:START -->';
const END = '<!-- BLOG-POST-LIST:END -->';

const res = await fetch(FEED_URL);
if (!res.ok) throw new Error(`Feed request failed: ${res.status} ${res.statusText}`);
const xml = await res.text();

const decode = (s) =>
	s
		.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;|&apos;/g, "'")
		.replace(/&amp;/g, '&');

const field = (item, tag) => decode(item.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1]?.trim() ?? '');

// Dates are shown in Korea time, the same as on the blog.
const formatDate = (date) =>
	new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })
		.format(date)
		.replaceAll('-', '.');

const posts = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
	.map(([, item]) => ({
		title: field(item, 'title'),
		link: field(item, 'link'),
		date: new Date(field(item, 'pubDate')),
	}))
	.filter((post) => post.title && post.link)
	.sort((a, b) => b.date - a.date)
	.slice(0, LIMIT);

// An empty feed is more likely a broken build than a blog with no posts,
// so keep the current list instead of wiping it.
if (posts.length === 0) {
	console.log('Feed has no posts; README left unchanged.');
	process.exit(0);
}

const lines = posts.map((post) => {
	const title = post.title.replace(/([[\]\\])/g, '\\$1');
	const date = Number.isNaN(post.date.valueOf()) ? '' : ` <sub>${formatDate(post.date)}</sub>`;
	return `- [${title}](${post.link})${date}`;
});

const readme = await readFile(README, 'utf8');
const start = readme.indexOf(START);
const end = readme.indexOf(END);
if (start === -1 || end === -1 || end < start) throw new Error('README is missing the BLOG-POST-LIST markers.');

const next = `${readme.slice(0, start + START.length)}\n${lines.join('\n')}\n${readme.slice(end)}`;
if (next === readme) {
	console.log('README already up to date.');
} else {
	await writeFile(README, next);
	console.log(`README updated with ${posts.length} post(s).`);
}
