// Jira does not return an "archived" flag on a work item, but archiving and restoring each add
// a softArchived change to its history. The latest such change says whether it is archived now.
export function isArchived(issue) {
  let latest = null;
  for (const h of issue?.changelog?.histories || []) {
    for (const item of h.items || []) {
      if (item.fieldId !== 'softArchived' && item.field !== 'softArchived') continue;
      const at = Date.parse(h.created);
      if (!latest || at >= latest.at) latest = { at, archived: item.to === 'true' };
    }
  }
  return latest ? latest.archived : false;
}
