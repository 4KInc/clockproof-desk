// Plain sentences for empty and partial states, so a person always knows why a screen looks
// the way it does and what to do next. Pure: no I/O. The same wording is used by the panel,
// Returns at risk, Get started and the read-only actions.

const EVIDENCE = /\.(cpx|bin|csv)$/i;

export const STATE_TEXT = {
  noDetails: 'Not checked yet: this work item has no return details. Enter the VIN or the return reading below, then attach the mileage evidence; Clockproof Desk checks it as soon as you save.',
  noEvidence: 'No mileage evidence attached yet. Attach a signed history (.cpx) or a readings file (.csv with date, odometer_km, tier, source); the work item is checked again by itself.',
  noReturnReading: 'No return reading yet, so there is nothing to compare the evidence with. Enter the reading from the odometer at the return in Edit return details.',
  unknownKey: 'The signed history is signed by a key that is not enrolled for this car, so it does not count. An admin can enrol the key on Apps → Clockproof Desk → Vehicles after checking it with the car\'s maker or telematics provider; this work item is then checked again.',
  notOpened: 'has not been checked by Clockproof Desk yet: it has no return details, or no evidence has been attached or edited since the app was installed. Open its Mileage evidence panel to check it now.',
  graphEmpty: 'Nothing linked to this work item, and no other checked returns from its reporter. New work items can take a few minutes to appear in Teamwork Graph.',
  graphDown: 'Teamwork Graph did not answer. The verdict above does not depend on it.',
  graphNote: 'From Teamwork Graph, showing only what you can see. New work items can take a few minutes to appear. The verdict above does not depend on it.',
  noReturns: 'No returns checked yet. Return work items appear here once Clockproof Desk has checked them: when a work item with return details gets an attachment or an edit, or someone opens its Mileage evidence panel.',
  noVehicles: 'No vehicles enrolled yet. Without an enrolled key, a signed history is reported as UNKNOWN KEY and does not count; readings files are still checked. Loading the demo enrols the sample vehicles.',
  noRovo: 'Needs Rovo on the site. Without Rovo, skip this step: the panel, the hold, the release check and Returns at risk all work without it.',
};

// Why the panel has no result yet.
export function emptyStateOf(issue) {
  if (!issue) return STATE_TEXT.noDetails;
  if (issue.returnKm === null && !issue.vin) return STATE_TEXT.noDetails;
  return STATE_TEXT.noEvidence;
}

// Extra lines under a verdict when part of the evidence is missing or does not count.
export function evidenceNotes(result, issue) {
  const notes = [];
  if (!result || result.skipped) return notes;
  const attached = (issue?.attachments || []).filter((a) => EVIDENCE.test(a.name)).length;
  const used = (result.chains || []).length + (result.timeline || []).filter((t) => t.tier && t.tier !== 'R').length;
  if (!attached && !used) notes.push(STATE_TEXT.noEvidence);
  if (result.returnKm === null || result.returnKm === undefined) notes.push(STATE_TEXT.noReturnReading);
  if ((result.reasons || []).some((r) => r.code === 'UNKNOWN KEY')) notes.push(STATE_TEXT.unknownKey);
  return notes;
}

// What the "Across Jira" section says when Teamwork Graph has nothing, or failed.
export function graphStateOf(g) {
  if (!g || g.error) return STATE_TEXT.graphDown;
  if (!g.linked?.length && !g.reporterReturns?.length) return STATE_TEXT.graphEmpty;
  return null;
}
