// One plain-English line per verdict. The panel, Returns at risk, the agent's actions, the MCP
// tools and SKILL.md all use these exact words (test/consistency.test.js checks SKILL.md).
export const MEANING = {
  'SETTLED': 'A signed odometer history proves the distance, and it matches the return reading.',
  'ROLLBACK SUSPECTED': 'An earlier trusted reading is higher than the return reading: the odometer went backwards.',
  'BLOCKER SUSPECTED': 'The signed history shows the car was driven while the odometer was not counting.',
  'CHAIN VOID': 'The signed history was altered or cannot be trusted, so it is set aside.',
  'CONSISTENT, NOT PROVEN': 'The readings agree with the return reading, but none of them proves it.',
  'INSUFFICIENT EVIDENCE': 'There is not enough evidence to check the return reading.',
};

export const CLERICAL_MEANING = 'A reading drops, but the drop looks like a typing slip, not a rolled-back odometer.';

export const meaningOf = (verdict, clerical) => (clerical ? CLERICAL_MEANING : MEANING[verdict] || '');
