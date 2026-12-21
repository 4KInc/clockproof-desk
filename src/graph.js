// Teamwork Graph context for one return: the ticket's linked work, and other work items the
// same reporter raised, joined with Clockproof Desk's own verdicts. Read-only, and asked as the
// user, so the graph returns only what that person may see. Teamwork Graph API (Preview).
import apiModule, { route } from '@forge/api';
import { getResult } from './store.js';
import { holdStateOf, isBlocked } from './core/hold.js';

const api = apiModule.default ?? apiModule;

const RELATED = `query clockproof_relatedWork($id: ID!) {
  jiraWorkItemHierarchy(id: $id, kinds: [PARENT, CHILD, BLOCKS, BLOCKED_BY, LINKED], first: 25) {
    edges { node { __typename ... on JiraWorkItem { id key summary status { name } } } }
  }
}`;
const REPORTED = `query clockproof_reporterWork($userId: ID!) {
  atlassianUserReportedJiraWorkItems(userId: $userId, first: 25) {
    edges { node { __typename ... on JiraWorkItem { id key summary status { name } } } }
  }
}`;

async function graph(query, variables) {
  const res = await api.asUser().requestTeamworkGraph(query, variables);
  const body = await res.json();
  if (body.errors?.length) console.warn('teamwork graph', JSON.stringify(body.errors).slice(0, 500));
  return body.data || {};
}

const issueIdOf = (ari) => String(ari || '').split('/').pop();

async function withVerdicts(edges, selfId) {
  const items = (edges || []).map((e) => e?.node).filter((n) => n?.id);
  const out = [];
  for (const n of items) {
    const issueId = issueIdOf(n.id);
    if (issueId === String(selfId)) continue;
    const r = await getResult(issueId);
    out.push({ issueId, key: n.key || null, summary: n.summary || null, status: n.status?.name || null,
      verdict: r?.verdict || null, amount: r?.cash?.underKm > 0 ? r.cash.amount : null,
      onHold: isBlocked(holdStateOf(r)), holdResolved: Boolean(holdStateOf(r)?.resolved) });
  }
  return out;
}

export async function graphContext(issueId, cloudId) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueId}?fields=reporter`);
  const reporter = res.ok ? (await res.json()).fields?.reporter : null;
  const workItemAri = `ari:cloud:jira:${cloudId}:issue/${issueId}`;
  const [rel, rep] = await Promise.all([
    graph(RELATED, { id: workItemAri }),
    reporter?.accountId ? graph(REPORTED, { userId: `ari:cloud:identity::user/${reporter.accountId}` }) : {},
  ]);
  const linked = await withVerdicts(rel.jiraWorkItemHierarchy?.edges, issueId);
  const reporterItems = await withVerdicts(rep.atlassianUserReportedJiraWorkItems?.edges, issueId);
  const reporterReturns = reporterItems.filter((x) => x.verdict);
  return {
    reporter: reporter ? { name: reporter.displayName } : null,
    linked,
    reporterReturns,
    reporterOtherWork: reporterItems.length - reporterReturns.length,
    onHold: reporterReturns.filter((x) => x.onHold).length,
  };
}
