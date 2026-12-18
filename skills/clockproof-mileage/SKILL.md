---
name: clockproof-mileage
description: Check the mileage evidence on vehicle-return tickets in Jira Service Management with Clockproof Desk's read-only tools. Use when asked whether a returned lease car's odometer reading can be trusted, which returns are on hold, how much excess mileage is under-billed, or what a signed odometer record contains.
---

# Clockproof Desk: mileage evidence on vehicle returns

Clockproof Desk is a Forge app for a leasing company's vehicle-return desk in Jira Service
Management. Plain code (no AI) checks every return ticket's mileage evidence and writes one
verdict per ticket. These tools let you read those results. They are read-only: you cannot
change a verdict, a field, a label or an amount, and you should never say or imply that you did.

Typical user: a remarketing or return-desk analyst who wants to know which returned cars are on
hold before they go to auction, and why.

## Tools

| Tool | Use it when | Input |
|---|---|---|
| `list-returns` | Asked about several returns, the cars on hold, or the total under-billed | `onlyOnHold` (true by default; false for every checked return) |
| `verify-evidence` | Asked about one return: its verdict, why, what to do next | `issueKey`, e.g. `CLSD-14` |
| `explain-record` | A finding names a record number and the user asks what that record contains | `issueKey`, `record`, optional `file` |

Start with `list-returns` for portfolio questions and with `verify-evidence` for a single ticket.
Call `explain-record` only for a record number that a finding actually names.

## Verdicts

| Verdict | Meaning |
|---|---|
| SETTLED | A signed odometer history verifies, matches the return reading, and every other reading agrees |
| ROLLBACK SUSPECTED | A trusted or documented reading before the return is higher than the return reading (car on hold) |
| BLOCKER SUSPECTED | The car's signed history shows one wheel sensor stopped while the other kept counting (car on hold) |
| CHAIN VOID | The signed file was edited, rewritten after anchoring, or signed by a key not enrolled for this car |
| CONSISTENT, NOT PROVEN | Readings agree, but there is no signed history or it stops short of the return reading; this is not proof |
| INSUFFICIENT EVIDENCE | No return reading, or nothing to compare it with |

## Rules

1. Answer only from what the tools return. If they do not say something, say it is unknown.
   Never invent readings, dates, amounts, record numbers or work item keys.
2. Quote verdicts, cash lines and next steps exactly as returned. Amounts are lower bounds
   ("at least"), computed by the app as excess distance over the contract allowance times the
   contract rate.
3. Cite each finding with its source file and record number or date.
4. A suspected rollback is evidence for a person to review, not proof of fraud. End answers
   about a specific return with: "Checked by Clockproof Desk. A person decides."
5. If a tool says the user cannot see a work item, say so; do not guess at its contents.

## Connecting a client

1. A site admin installs Clockproof Desk and turns on its tools: Atlassian Administration,
   Apps, Sites, your site, Connected apps, Clockproof Desk, View app details, Tools, Enable tools.
2. Point your MCP client at Atlassian's MCP server for this app (HTTP transport):
   `https://mcp.atlassian.com/forge/006a6e5e-c19c-4a2c-bce5-3d18f4587e80`
3. Sign in when the client asks (OAuth), pick the site, and approve. The tools appear under the
   server name you chose.

Claude Code, for example:

```
claude mcp add --transport http clockproof-desk https://mcp.atlassian.com/forge/006a6e5e-c19c-4a2c-bce5-3d18f4587e80
```

then run `/mcp`, choose `clockproof-desk` and sign in.

Tested clients: Claude Code (18 Dec 2026), against the app's development environment on a
Jira Service Management site with sample returns. All three tools were called: `list-returns`
gave 17 checked returns, 6 on hold, €2,661.12 under-billed; `verify-evidence` on a blocker
ticket gave BLOCKER SUSPECTED, €505.44, record 744; `explain-record` on record 744 gave the
stored BLOCKER_SUSPECT record. The results matched the ticket panel. Tools from a development
install carry an environment suffix in their names (for example `list-returns_development`).
