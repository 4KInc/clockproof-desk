// Verdict colours and a plain-English line for each verdict, shared by the panel and the Apps page.
export const LOZENGE = {
  'SETTLED': 'success',
  'ROLLBACK SUSPECTED': 'removed',
  'BLOCKER SUSPECTED': 'removed',
  'CHAIN VOID': 'moved',
  'CONSISTENT, NOT PROVEN': 'inprogress',
  'INSUFFICIENT EVIDENCE': 'default',
};

export { MEANING, CLERICAL_MEANING, meaningOf } from '../core/meaning.js';
