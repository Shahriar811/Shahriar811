import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(__dirname, "config.json");
const DATA_DIR = path.join(__dirname, "data");
const OUT_PATH = path.join(DATA_DIR, "github.json");

const GRAPHQL_ENDPOINT = "https://api.github.com/graphql";

async function graphql(query, variables, token) {
  const res = await fetch(GRAPHQL_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "profile-cards-fetcher",
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body.slice(0, 400)}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

const MAIN_QUERY = `
  query ProfileData($login: String!, $repoCursor: String) {
    user(login: $login) {
      login
      name
      followers {
        totalCount
      }
      repositories(
        first: 100
        after: $repoCursor
        ownerAffiliations: OWNER
        isFork: false
        privacy: PUBLIC
      ) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          stargazerCount
          isArchived
          languages(first: 12, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
      pullRequests(states: [OPEN, CLOSED, MERGED]) {
        totalCount
      }
      issues(states: [OPEN, CLOSED]) {
        totalCount
      }
      contributionsCollection {
        totalCommitContributions
        restrictedContributionsCount
        totalPullRequestContributions
        totalIssueContributions
        totalRepositoryContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
    }
  }
`;

function computeStreaks(days) {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let longest = { length: 0, start: null, end: null };
  let runLen = 0;
  let runStart = null;

  for (const day of sorted) {
    if (day.count > 0) {
      if (runLen === 0) runStart = day.date;
      runLen += 1;
      if (runLen > longest.length) {
        longest = { length: runLen, start: runStart, end: day.date };
      }
    } else {
      runLen = 0;
      runStart = null;
    }
  }

  // Current streak counts backwards from today; allow today to be 0 if yesterday was active.
  let current = { length: 0, start: null, end: null };
  if (sorted.length > 0) {
    let idx = sorted.length - 1;
    if (sorted[idx].count === 0 && idx > 0 && sorted[idx - 1].count > 0) {
      idx -= 1;
    }
    let endDate = null;
    let startDate = null;
    let len = 0;
    while (idx >= 0 && sorted[idx].count > 0) {
      if (endDate === null) endDate = sorted[idx].date;
      startDate = sorted[idx].date;
      len += 1;
      idx -= 1;
    }
    if (len > 0) {
      current = { length: len, start: startDate, end: endDate };
    }
  }

  return { current, longest };
}

function levelToNumber(level) {
  switch (level) {
    case "FIRST_QUARTILE":
      return 1;
    case "SECOND_QUARTILE":
      return 2;
    case "THIRD_QUARTILE":
      return 3;
    case "FOURTH_QUARTILE":
      return 4;
    default:
      return 0;
  }
}

async function main() {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
  if (!token) {
    console.log(
      "GITHUB_TOKEN is not set — skipping live GitHub fetch. Cards will render with clearly labeled sample data."
    );
    return;
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
  const login = config.username;
  if (!login) {
    throw new Error("profile/config.json is missing 'username'");
  }

  let cursor = null;
  let hasNextPage = true;
  let userMeta = null;
  const langBytes = new Map();
  let totalStars = 0;

  while (hasNextPage) {
    const data = await graphql(MAIN_QUERY, { login, repoCursor: cursor }, token);
    const user = data?.user;
    if (!user) {
      throw new Error(`GitHub user '${login}' not found.`);
    }
    if (!userMeta) userMeta = user;

    for (const repo of user.repositories.nodes || []) {
      totalStars += repo.stargazerCount || 0;
      for (const edge of repo.languages?.edges || []) {
        const name = edge.node?.name;
        if (!name) continue;
        const prev = langBytes.get(name) || {
          name,
          size: 0,
          color: edge.node.color || "#E1141A",
        };
        prev.size += edge.size || 0;
        if (edge.node.color) prev.color = edge.node.color;
        langBytes.set(name, prev);
      }
    }

    hasNextPage = Boolean(user.repositories.pageInfo?.hasNextPage);
    cursor = user.repositories.pageInfo?.endCursor || null;
  }

  const cc = userMeta.contributionsCollection;
  const weeks = (cc.contributionCalendar.weeks || []).map((week) =>
    (week.contributionDays || []).map((d) => ({
      date: d.date,
      count: d.contributionCount,
      level: levelToNumber(d.contributionLevel),
    }))
  );
  const allDays = weeks.flat();
  const streaks = computeStreaks(allDays);

  const languages = [...langBytes.values()]
    .sort((a, b) => b.size - a.size)
    .map((entry) => ({
      name: entry.name,
      bytes: entry.size,
      color: entry.color,
    }));

  const totalLangBytes = languages.reduce((acc, l) => acc + l.bytes, 0) || 1;
  const languagesWithPct = languages.map((l) => ({
    ...l,
    percent: Number(((l.bytes / totalLangBytes) * 100).toFixed(2)),
  }));

  const payload = {
    fetchedAt: new Date().toISOString(),
    username: userMeta.login,
    name: userMeta.name || config.fullName || userMeta.login,
    followers: userMeta.followers.totalCount,
    stats: {
      commits:
        (cc.totalCommitContributions || 0) +
        (cc.restrictedContributionsCount || 0),
      prs: userMeta.pullRequests.totalCount,
      issues: userMeta.issues.totalCount,
      stars: totalStars,
      repos: userMeta.repositories.totalCount,
    },
    contributions: {
      total: cc.contributionCalendar.totalContributions,
      weeks,
      currentStreak: streaks.current,
      longestStreak: streaks.longest,
    },
    languages: languagesWithPct,
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OUT_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(
    `Fetched GitHub data for ${login} → ${path.relative(ROOT, OUT_PATH)} ` +
      `(${payload.stats.repos} repos, ${payload.contributions.total} contributions, ${languagesWithPct.length} languages).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
