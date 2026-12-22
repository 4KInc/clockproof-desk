# Clockproof Desk

When a leased car comes back, Clockproof Desk checks every piece of mileage evidence on the Jira Service Management return ticket, gives one verdict, and puts a cash figure on a rolled-back or blocked odometer before the car is billed or resold.

![The Mileage evidence panel on a return ticket: ROLLBACK SUSPECTED, at least €381.60 under-billed, with the readings that prove it](docs/images/rollback-cash.png)

**Install:** [Install on your Jira site](https://developer.atlassian.com/console/install/006a6e5e-c19c-4a2c-bce5-3d18f4587e80?signature=AYABeMl9uEDeHqw0J48KijYfs3sAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBpa%2FHl59Trdr7YCc6QSndawAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCTmwZHOXPK8WjYWKAIBEIA7nwiSklrPJJhGsJdVYpYa3ocHfI%2BkhJF3Pw%2FiHXvkHCRYE8HB409qFhVodFC49FjXHHszt3zojV6IdmMAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHxP%2FD4MkzKGI%2FlmvXgHHkmAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM3tKsRISjWmfR4q%2BbAgEQgDtHHkEm3x1YS06IBFVa5fPuxM4S9YA0123nA64J3cEMHaB37FYTd%2BJv6b4rq01TsfoLlcY7V7my8lF%2FOwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARBT3vqtzftUt%2B4AfPWDWiIAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxSAHTenqUkRXuUVtUCARCAO2OuhXmAt%2FBv93nw%2FUh29XzabP3YHKyNI4BEfS%2BayHNxMiQsB6n7YjyIhZra9iE8%2FvT6NlKyYyXh%2BvZqAgAAAAAMAAAQAAAAAAAAAAAAAAAAAOibaIReTld7phTw4OyzYLn%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI30TYqISKVjJm7kmNhyLBAHgRJ0C%2F9V5mZIcrzQ0a5Z%2FCdN0bkDyqT2%2FNVMjoHn0wz1hYg%2FW4nsYy7L5amT7pNb%2F4%3D&product=jira) · **Video:** [Clockproof Desk demo (4:50)](https://youtu.be/SrzTmIHOAxY) · **Built on:** Atlassian Forge (Jira custom fields, issue panel and issue context, event trigger, workflow validator, Apps menu page, Rovo agent and actions, Rovo MCP, Teamwork Graph) · [Privacy](PRIVACY.md) · [MIT licence](LICENSE)

**At a glance:** a Forge app for Jira Service Management (category: Apps for Specialized Industries, automotive). It runs entirely on Atlassian: no server of ours, no data sent outside Atlassian.

| Atlassian piece | What it does in Clockproof Desk |
|---|---|
| Jira Service Management + 6 Forge custom fields | The return ticket is the case file: vehicle, return reading, date, allowance, rate and the read-only verdict |
| Forge trigger + verifier (plain code, no AI) | Checks every ticket on create, edit and attachment; writes one verdict, a hold and a cash figure |
| Issue panel and issue context (UI Kit) | Evidence with source file and record number, readings timeline, draft decision, edit-and-re-verify, Resolve hold; the same panel also sits in the ticket's right-hand column for spaces that do not offer app panels |
| Workflow validator (Forge function) | A held car cannot be released until a person resolves the hold with a reason; removing the label does not get around it |
| Apps menu page | Returns at risk: a "needs you" list (held cars and broken signed histories, most money first), then every checked return with filters (on hold, under-billed, needs a look, settled), a verdict picker and search; the total under-billed, the cars on hold, and each resolved hold with who resolved it and why |
| Rovo agent, run from Jira Automation | Posts a cited internal note explaining each new verdict; never changes it |
| Rovo MCP | The same read-only checks from an outside AI client (tested with Claude Code) |
| Teamwork Graph API | The return's linked work and the reporter's other returns, with their verdicts |
| Forge KVS | Enrolled vehicle keys and anchored records (entered on the Vehicles tab), so a rewritten or older history is caught; the hold, read by the release validator |

From evidence to decision, in Jira: files attached → verified on the ticket → verdict, hold and cash figure → agent explains → a person reviews the draft decision → release blocked until a person resolves the hold with a reason.

**Proof you can check:**
- A registry reading of 46,390 km against a return reading of 43,210 km: the ticket turns **ROLLBACK SUSPECTED** with *"Under-billed by at least 3,180 km × €0.12 = €381.60. Hold before remarketing."*
- **Tested on real data:** we ran the verifier on 2,018,611 real UK car histories (DVSA MOT open data). It flagged 0.17% (a later reading lower than an earlier one), and about a quarter of those look like data-entry slips (km/miles mix-ups, missing digits). The app's own rule recognises the clearest of them (491 cars, about 1 in 7 of those flagged): it still holds the car but shows no amount until the reading is checked. This is how the verifier behaves on real readings, not a fraud-detection accuracy: the public data does not say which drops were fraud. [Method and results](docs/real-data-backtest.md).
- **What that means at one desk:** At a desk taking 1,000 returns a year, that rate means about 1.7 holds a year, of which about 0.2 would be likely typing slips held with no amount (1 in 7). This assumes the MOT drop rate (0.17%) carries over to lease returns, which is unproven. (`node tools/desk-projection.mjs`)
- **Check the backtest yourself:** `npm run backtest:sample` re-runs the verifier on 200 of those real pairs (every verdict and both data-entry patterns) and checks each against its recorded verdict.
- Type your own numbers: lower a return reading below an inspection reading and the verdict flips; lower the allowance and the cash figure is recalculated (step 4 below).
- Load the six demo returns from the Clockproof Desk page and each ticket's verdict matches the expected one listed below.
- Change one byte in a signed history file and attach it again: the ticket turns **CHAIN VOID** and names the exact record (for example `record 400: signature invalid`).
- `npm test`: 95 tests. 23 of them are golden vectors whose expected results come from Clockproof's reference verifier (`cp-verify.py`); the JavaScript port matches it on every one, including the failing record index and the error text.

## The problem

A rolled-back odometer costs a leasing company twice. The car is under-billed for excess mileage when it comes back, and then it is resold carrying a false reading under the lessor's name. Carfax [estimated in December 2025](https://investingnews.com/carfax-odometer-rollbacks-see-dramatic-jump-of-14-to-2-45-million-vehicles/) that about 2.45 million US cars have suspected rolled-back odometers, up 14% in a year, each losing around $3,300 in value (a vendor estimate). The return desk usually has the evidence to catch it: a telematics export, a registry or inspection reading, a service record. In Belgium, lessors in the Renta federation already [report the odometer readings from their end-of-contract inspections to Car-Pass at least once a month](https://www.fleet.be/renta-en-car-pass-versterken-samenwerking-tegen-kilometerfraude/) (a voluntary agreement, renewed in October 2026). More is coming: under the EU's [provisional roadworthiness agreement of 2 December 2026](https://www.consilium.europa.eu/en/press/press-releases/2026/12/02/roadworthiness-package-council-and-parliament-agree-on-updated-eu-rules-on-inspections-of-vehicles-and-their-registration/), member states will record odometer readings from periodic tests in a national database or register, and manufacturers will have to transmit readings from connected vehicles at regular intervals. But that evidence is scattered across files and systems, and nobody puts a number on it at the moment the bill goes out.

The same check fits any service desk that bills on a meter reading (rental cars, fleet services, equipment leasing); vehicle returns at a leasing company are the first case. We found no Atlassian Marketplace app that checks odometer or mileage evidence.

## One return, start to finish

Demo return CP-DEMO-0002: a car comes back reading **43,210 km**, on a 40,000 km allowance at €0.12 per extra km. The return desk would bill 3,210 km.

1. **The evidence is attached** to the return ticket: a telematics export and a registry inspection record.
2. **The verifier runs on its own**, with no AI. It finds two trusted readings higher than the return reading, the highest 46,390 km on 2026-09-28: the odometer went backwards.
3. **One verdict, one number.** The ticket turns **ROLLBACK SUSPECTED**, gets the `clockproof-hold` label, and the panel says *"Under-billed by at least 3,180 km × €0.12 = €381.60. Hold before remarketing."* Each finding names its source file (screenshot above).
4. **The agent explains it.** Automation runs the *Return Mileage Analyst* when the verdict changes, and it posts an internal note citing the files and readings. It never changes the verdict.

   ![Internal notes from the Return Mileage Analyst, citing the readings and files behind each verdict](docs/images/agent-note.png)

5. **The car cannot be released.** With the app's validator on the workflow, moving the ticket to Done is refused while the car is on hold, with the reason. Removing the `clockproof-hold` label by hand changes nothing: the validator reads the hold from the app's own storage, which no user can edit, and the label is put back. A person who can edit the ticket presses **Resolve hold** and picks a reason; the reason and time are kept, an internal comment names them, and the release goes through. The verdict never changes.

   ![Jira refusing the Complete transition because Clockproof Desk has the vehicle on hold, with the panel's Resolve hold button behind](docs/images/release-blocked.png)

6. **The pattern shows across Jira.** From Teamwork Graph, the panel lists the reporter's other checked returns and their verdicts, so a customer with several suspect returns stands out.

   ![The Across Jira section: the reporter's other returns with their verdicts and amounts](docs/images/across-jira.png)

7. **The desk sees the total.** *Returns at risk* lists every checked return the viewer can see, the total under-billed and the cars on hold, largest first. (This screenshot is from our test site, where the six demo returns were loaded twice.)

   ![Returns at risk: €1,931.28 under-billed at least, 5 of 12 cars on hold, 16,094 km hidden](docs/images/returns-at-risk.png)

A signed history that was edited by hand is caught down to the record: change one byte and the ticket turns **CHAIN VOID** with `record 750: signature invalid`.

<img src="docs/images/chain-void.png" width="560" alt="CHAIN VOID: record 750 of the signed history has an invalid signature">

## What it does

1. **A return ticket arrives** with the vehicle, return reading, return date, contract allowance and rate per km, and the evidence attached: a signed history (`.cpx`) and/or readings files (`.csv`).
2. **Plain code checks it, with no AI involved.** A Forge trigger runs on every new ticket, edit and attachment, for tickets that name a vehicle or a return reading. The verifier re-checks every Ed25519 signature and BLAKE2b link in a signed history, compares it with the vehicle's enrolled key and the last record the registry anchored, and checks all dated readings against each other and against the return reading.
3. **One verdict per ticket**, written to the app's own read-only *Mileage verdict* field. Rollback and blocker verdicts also put the car on hold, shown by the `clockproof-hold` label.

   | Verdict | When | Next step shown |
   |---|---|---|
   | SETTLED | A signed history verifies, matches the return reading, and every other reading agrees | Bill on the signed distance; release |
   | ROLLBACK SUSPECTED | A trusted or documented reading on or before the return date is higher than the return reading, or the signed history is an older copy than one already seen | Hold; cite the readings and the cash figure |
   | BLOCKER SUSPECTED | The car signed that one wheel sensor stopped while the other kept counting | Hold; cite the window and the witness distance |
   | CHAIN VOID | The signed file was edited (TAMPERED), rewritten after it was anchored (FORK), or signed by a key not enrolled for this car (UNKNOWN KEY) | Treat the file as void; judge on the other readings |
   | CONSISTENT, NOT PROVEN | Readings agree, but there is no signed history, or it stops short of the return reading | Proceed; this is not proof |
   | INSUFFICIENT EVIDENCE | No return reading, or nothing to compare it with | Request an inspection reading |

4. **The cash figure.** For a rollback or blocker: `under-billed km = max(0, true − allowance) − max(0, reported − allowance)`, times the contract rate. "True" is the highest distance the evidence proves, so the panel says "at least". It is an amount for a person to review before billing, not money recovered. Within the allowance it bills nothing and says the reading still needs correcting before resale. Money is computed in whole 1/10,000 units, never floats.
5. **The Mileage evidence panel** on the ticket shows the verdict, the cash line, a "Why" table (each finding with its source file and record number), the readings timeline, the signed-history events, and a draft decision. It works on any Jira Service Management site, with or without Rovo.
6. **The Return Mileage Analyst** (a Rovo agent) explains a verdict in plain English from the verifier's facts. It never decides or changes the verdict. An Automation rule runs it whenever the verdict changes and posts its explanation as an internal comment for a person to act on. Ask it "Which returns are on hold?" and it lists them with the amounts; ask "Which hold was resolved?" and it names the ticket, who resolved it, when, and the reason they gave.
7. **Returns at risk** (Apps → Clockproof Desk): the returns that need someone first (held cars and broken signed histories, most money first), then every checked return the viewer can see, with filters, a verdict picker and search, the total under-billed, the cars on hold and the hidden distance.
8. **A held car cannot be released.** A workflow validator refuses the release transition (for example Done) while the car is on hold, with the reason. It reads the hold from the app's own storage, not from the label, so removing the label does not release the car (and the label is put back). **Resolve hold** on the panel, for people who can edit the ticket, takes a reason (*Reading corrected after inspection*, *Rollback confirmed, billed*, *Evidence was wrong or belongs to another car*, or *Other* with a note), keeps it with the time, posts an internal comment naming the person, and lets the release through. New evidence that changes the outcome puts the car on hold again.
9. **Across Jira, from Teamwork Graph:** the panel shows the return's linked work and the other returns the same reporter raised, each with its verdict, so a customer with several suspect returns stands out.
10. **From any AI client, through MCP:** the same three read-only checks are exposed through Rovo MCP, so an analyst can ask their own AI assistant which returned cars are on hold before they go to auction.

## What is real, and what is not

- **Real:** the verifier, the trigger, the fields, the panel, the cash figure, the overview, the release blocker, the Teamwork Graph context, the agent and the Automation loop all run on a live Jira Service Management site. The verifier is a port of Clockproof's reference verifier and is tested against it.
- **Real data, offline:** the [backtest on 2.0 million UK MOT histories](docs/real-data-backtest.md) runs the same verdict code on public DVSA data (Open Government Licence v3.0). It is a script, not a live integration.
- **Sample data:** all six demo returns. The signed histories are generated by `tools/make-demo.py` in the Clockproof record format with demo keys (not recorded on a car). Each was checked with the reference verifier when it was generated. The readings files use a made-up CSV format and come from no real provider. No live telematics or registry integration exists.
- **Not built:** Assets integration, Marketplace listing, signed histories from production cars, and a live link to a registry or telematics provider (an admin types or attaches each key and anchor; see *Use it with real cars*). A signed in-car history is where regulation may point next, not what cars produce today; that is why the app also works on ordinary readings files.
- **AI's role is limited.** Rovo explains; it never sets the verdict, the field, the label or the money. Same evidence, same verdict, every time.

## Try it (judges)

Needs a Jira Service Management site where you are an organization admin; Atlassian requires that for apps that read Teamwork Graph. A free site you create yourself works, because its creator is the organization admin. For the agent, the site needs Rovo (a site from `forge site provision` has it); everything else works without Rovo.

1. **Install** from [this install link](https://developer.atlassian.com/console/install/006a6e5e-c19c-4a2c-bce5-3d18f4587e80?signature=AYABeMl9uEDeHqw0J48KijYfs3sAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBpa%2FHl59Trdr7YCc6QSndawAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCTmwZHOXPK8WjYWKAIBEIA7nwiSklrPJJhGsJdVYpYa3ocHfI%2BkhJF3Pw%2FiHXvkHCRYE8HB409qFhVodFC49FjXHHszt3zojV6IdmMAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHxP%2FD4MkzKGI%2FlmvXgHHkmAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM3tKsRISjWmfR4q%2BbAgEQgDtHHkEm3x1YS06IBFVa5fPuxM4S9YA0123nA64J3cEMHaB37FYTd%2BJv6b4rq01TsfoLlcY7V7my8lF%2FOwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARBT3vqtzftUt%2B4AfPWDWiIAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxSAHTenqUkRXuUVtUCARCAO2OuhXmAt%2FBv93nw%2FUh29XzabP3YHKyNI4BEfS%2BayHNxMiQsB6n7YjyIhZra9iE8%2FvT6NlKyYyXh%2BvZqAgAAAAAMAAAQAAAAAAAAAAAAAAAAAOibaIReTld7phTw4OyzYLn%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI30TYqISKVjJm7kmNhyLBAHgRJ0C%2F9V5mZIcrzQ0a5Z%2FCdN0bkDyqT2%2FNVMjoHn0wz1hYg%2FW4nsYy7L5amT7pNb%2F4%3D&product=jira) and pick your site.
2. **Load the demo.** Open `https://<your-site>.atlassian.net/jira/apps/006a6e5e-c19c-4a2c-bce5-3d18f4587e80/27848212-f37a-4343-a605-7a97f7cfed0c` (replace `<your-site>`), or in Jira's sidebar **Apps → Clockproof Desk**, then the **Get started** tab (also under Jira settings → Apps → Clockproof Desk).
    Pick a service space and press **Load demo returns** (Returns at risk covers the whole site, so on a site with no other checked returns it shows just these six). Six tickets are created, each with a table row showing its expected and actual verdict (about 40 seconds in all on our clean test site). Then open the **Returns at risk** tab: at least €887.04 under-billed, 2 of 6 cars on hold.
3. **Open the rollback ticket** ("Return CP-DEMO-0002: registry reading is higher than the return reading") and click **Mileage evidence** in the toolbar under the title. If that button is missing (on our free test site, Jira did not offer app panels in the default service space), open **Mileage evidence** at the bottom of the right-hand column instead (under **Apps** in a team-managed space): it is the same panel. The verdict, the hold, the release check and Returns at risk work in every space either way. Expected verdicts:

   | Ticket | Verdict | Deciding finding |
   |---|---|---|
   | CP-DEMO-0001 | SETTLED | 857 records verify; signed 38,950 km = return reading |
   | CP-DEMO-0002 | ROLLBACK SUSPECTED, at least €381.60 | Registry reading 46,390 km on 2026-09-28 > return 43,210 km |
   | CP-DEMO-0003 | BLOCKER SUSPECTED, at least €505.44 | From record 744 one sensor stopped; 4,212.5 km driven but not on the odometer |
   | CP-DEMO-0004 | CHAIN VOID (TAMPERED) | `record 750: signature invalid` |
   | CP-DEMO-0005 | CHAIN VOID (FORK) | Record 731 differs from the one the registry anchored |
   | CP-DEMO-0006 | CONSISTENT, NOT PROVEN | Readings agree; no signed history |

4. **Type your own numbers.** Open CP-DEMO-0006 (CONSISTENT, NOT PROVEN; its inspection reading is 27,310 km) → **Mileage evidence → Edit return details**:
   - Set **Return reading** to `26000` → **Save and verify**. The verdict flips to **ROLLBACK SUSPECTED**. The car is still within its 30,000 km allowance, so it bills nothing and says the reading must be corrected before resale.
   - Set **Contract allowance** to `25000` → **Save and verify**. Now: *"Under-billed by at least 1,310 km × €0.12 = €157.20. Hold before remarketing."*

   Any values work; the verdict and the money are recomputed from what you type.
5. **Edit a byte (optional).** Download `CP-DEMO-0001-history.cpx` from the SETTLED ticket, then run:
   ```sh
   node -e "const fs=require('fs');const b=fs.readFileSync('CP-DEMO-0001-history.cpx');b[40+400*192+20]^=1;fs.writeFileSync('CP-DEMO-0001-edited.cpx',b)"
   ```
   Attach `CP-DEMO-0001-edited.cpx` to the same ticket and delete the original. The verdict turns CHAIN VOID with `record 400: signature invalid`.

   **Enrol a vehicle (optional).** On **Apps → Clockproof Desk → Vehicles**, press **Remove…** then **Remove** on `SAMPLECP000000001`: the page re-checks that car's open returns and the SETTLED ticket turns CHAIN VOID (unknown key). Now enrol it again: type `SAMPLECP000000001`, attach `CP-DEMO-0001-history.cpx`, compare the key shown, tick *The key matches* and press **Enrol vehicle**. The ticket is SETTLED again.
6. **Let the agent explain each new verdict (optional, needs Rovo).** Once per site, connect Automation to Rovo when Jira asks. Then in the project: Space settings → Automation → Create flow:
   - Trigger **Field value changed**, field **Mileage verdict**.
   - Action **Use agent** → **Return Mileage Analyst**, prompt `Explain the mileage verdict on {{issue.key}}.`
   - Action **Comment on work item**, comment `{{agentResponse}}`, visibility internal, **untick "Prevent duplicates"**.

   Change a return reading as in step 4. The verdict changes and an internal comment from the agent follows in about 10 seconds.
7. **Ask Rovo (optional).** Open Rovo chat, pick *Return Mileage Analyst* and ask "Explain the mileage verdict on <ticket key>" or "Which returns are on hold, and how much is under-billed?".
8. **Block the release (optional).** Space settings → Workflows → Edit workflow → the transition into **Done** (for example *Complete* or *Mark as done*) → Validate details → add **Clockproof hold blocks this transition** → Update workflow. (In a team-managed space: Space settings → Work types → pick the type → Edit workflow, then the same steps; add the six fields to the space first, see *Adopting*.) Now try to move the rollback ticket to Done: Jira refuses, with the reason. Remove the `clockproof-hold` label by hand and try Done again: Jira still refuses, and the label comes back within seconds. Use **Resolve hold** with a reason, and the release goes through, with the reason posted as an internal note.
9. **Use the tools from your own AI client (optional).** Atlassian Administration → Apps → Sites → your site → Connected apps → Clockproof Desk → View app details → Tools → **Enable tools**. Then connect an MCP client to `https://mcp.atlassian.com/forge/006a6e5e-c19c-4a2c-bce5-3d18f4587e80`, for example in Claude Code:
   ```sh
   claude mcp add --transport http clockproof-desk https://mcp.atlassian.com/forge/006a6e5e-c19c-4a2c-bce5-3d18f4587e80
   ```
   Run `/mcp`, sign in, pick your site, and ask "Which returns are on hold?". Steps for other clients are in [SKILL.md](skills/clockproof-mileage/SKILL.md).
10. **Across Jira.** On any demo ticket, the panel's *Across Jira* section lists your other checked returns from Teamwork Graph. New tickets can take a few minutes to appear in the graph.

**Checked on a clean site** (the production install on our judge test site, 21 Dec 2026): demo load 40 seconds, six of six verdicts as expected, in both a default service space and a customer service space. Typed numbers: the verdict flipped within about 2 seconds of saving. A removed `clockproof-hold` label came back after 5 seconds and Done was still refused; after **Resolve hold**, Done went through and the internal note named the person and the reason. Removing and re-enrolling `SAMPLECP000000001` on the Vehicles tab re-checked its three open returns in about 10 seconds each way (CHAIN VOID, then SETTLED). Attaching a copy of the signed history with one byte changed gave CHAIN VOID, `record 400: signature invalid`, within about 3 seconds. On our development site, the same release check worked in a team-managed space (once the six fields were added to it), and the Rovo agent answered "Which hold was resolved?" with the ticket, the person, the time and the reason.

## Use it with real cars

A signed history only counts once its key is enrolled for the car, and an anchor is what catches an older copy (ROLLBACK) or a rewritten one (FORK). On **Apps → Clockproof Desk → Vehicles** (admins only):

1. **Enrol a vehicle.** Type its VIN (17 characters, never I, O or Q) and its Ed25519 public key as the maker or telematics provider gives it (64 hex characters or base64). Or attach a `.cpx` and Clockproof Desk reads the key from its header and shows it in full, so you can compare it digit for digit with the provider's before you tick *The key matches* and save. A file can carry any key, which is why that check is yours to make.
2. **Record an anchor.** Type the record index and the BLAKE2b-256 hash of that record's body as a registry or telematics provider reports it, or take both from a `.cpx` you trust: the file is verified with its own key first, and the page warns that an anchor is only as trustworthy as its source (never take one from the customer whose car it is).
3. **Every change re-checks that car's open returns** (up to 20 at a time), and says what each one's verdict is now. Removing a key asks for confirmation; signed histories with it stop counting.

![The Vehicles tab: enrolled vehicles with their full public keys and anchored records, and the form to enrol a vehicle](docs/images/vehicles.png)

Bad input gets a plain answer, for example *"A VIN never contains I, O or Q (found O). Check for a 1 or a 0."* or *"That file does not verify (record 400: signature invalid), so it cannot give an anchor."* The checks are pure functions in `src/core/enrol.js`, with tests.

## Adopting Clockproof Desk

**Set-up, about 15 minutes for a site admin.**
1. Install the app. The six fields (Vehicle (VIN), Return reading (km), Return date, Contract mileage allowance (km), Excess rate per km, Mileage verdict) are created by the app; add the first five to your return request type and the Mileage verdict to the work item view. In a team-managed space, first add the six fields to the space (Space settings → Fields → Add field); until then Jira ignores values written to them and returns are not checked. Tested 21 Dec 2026: with the fields added, the release check works there the same way (refused while held, even with the label removed; allowed after Resolve hold).
2. Add the release check: in the return workflow, on the transition that releases the car (for example to Done), add the validator **Clockproof hold blocks this transition** (Get started, step 4).
3. Optional, needs Rovo: the Automation rule that posts the Return Mileage Analyst's explanation as an internal note on every new verdict (Get started, step 3).
4. Enrol your vehicles' keys and record their anchors on the Vehicles tab (*Use it with real cars*). Without this, returns are still checked against readings files; signed histories count once their key is enrolled.

**Readings files.** Any export you already have works once it is mapped onto four columns. Template: [`docs/readings-template.csv`](docs/readings-template.csv).

| Column | Format | Notes |
|---|---|---|
| `date` | `YYYY-MM-DD` | A real calendar date |
| `odometer_km` | kilometres, digits and an optional decimal point | Convert miles first (× 1.609344); a reading 1.61 times another is flagged as a likely km/miles mix-up |
| `tier` | `B` or `C` | B: trusted third-party snapshot (telematics, registry). C: typed from a document (inspection, service record, certificate) |
| `source` | free text | Shown in the panel and quoted by the agent; name the system and document |

The header line must be `date,odometer_km,tier,source`; lines starting with `#` are ignored, and a line that does not parse is reported, never guessed at. To map an export: keep its date and odometer columns, rename them, add the tier and source columns, and save as `.csv`. A spreadsheet's "Save as CSV" with those four columns is enough.

**Cost.** Clockproof Desk calls no LLM and sends nothing outside Atlassian, so it uses only Forge functions and app storage. Since 1 January 2026 Forge charges for usage above a free allowance that each app gets for itself (for example 200,000 GB-seconds of function compute a month), billed to the app developer, not the customer's site ([Forge platform pricing](https://developer.atlassian.com/platform/forge/forge-platform-pricing/), checked 21 Dec 2026). A check reads a ticket's attachments once and skips repeat checks of unchanged evidence. The Rovo agent and the Automation step use Rovo under the customer's own Atlassian plan.

**Other desks that bill on a meter reading.**
- **Car rental:** check-out and check-in readings against the telematics export, before the excess-mileage charge goes on the invoice.
- **Fleet services:** a service or maintenance request whose interval or bill depends on the odometer, checked against the fleet's telematics.
- **Equipment leasing:** hour meters on machinery returned at the end of a lease. The check itself does not depend on the unit, but today the fields, files and cash line say km, so this needs relabelling first.

## How it compares

| | Vehicle history report | National odometer registry (Car-Pass, RDW) | Fleet incident app in Jira | Manual review | Clockproof Desk |
|---|---|---|---|---|---|
| Runs at the return desk, on the ticket | No, a separate lookup | No, a separate lookup | Yes | Yes | Yes |
| Combines every kind of evidence on one ticket | Its own sources | Its own register | Attachments, not checked | By hand | Signed history, telematics, registry, inspection and service readings |
| Verifies a signed in-car history down to the record | No | No | No | No | Yes, every signature and link, naming the first bad record |
| Prices the under-billing at the contract rate | No | No | No | By hand | Yes, a lower bound in integer money |
| Recognises likely typing slips and withholds an amount | No | Not published | No | Sometimes | Yes: km/miles mix-ups and missing digits |
| Blocks release until a person resolves the hold, with a reason | No | No | Only with custom workflow rules | No | Yes, a workflow validator reading app storage |
| AI explanation, read-only | No | No | Varies | No | Yes, Rovo agent and MCP tools that cannot change a verdict |

Registries are the best source for the readings themselves; Clockproof Desk is meant to use them as tier B evidence, not to replace them.

## How Forge and Rovo are used

| Piece | Forge module | Job |
|---|---|---|
| Fields | `jira:customField` ×6 | Vehicle, return reading, return date, allowance, rate, and the read-only verdict. They install with the app, so there is no field setup. |
| Automatic check | `trigger` (issue created/updated, attachment created; `ignoreSelf`) | Runs the verifier. A fingerprint of the evidence and fields makes repeat events a no-op. |
| Panel | `jira:issuePanel` and `jira:issueContext` (UI Kit, one resource) | Verdict, cash figure, hold and Resolve hold, findings, readings, draft decision, Re-verify, Edit return details; the context copy is for spaces that do not offer app panels |
| Apps menu | `jira:globalPage` | Returns at risk for anyone on the desk (only work items they can see); Get started tab for admins |
| Admin | `jira:adminPage` (Get started, Vehicles) | Demo loader, currency, and the Vehicles tab: enrol a real car's key, record its registry anchor, remove a vehicle; admins only |
| Release blocker | `jira:workflowValidator` (Forge function) | Refuses a release transition while the car is on hold and no one has resolved the hold. It reads the app's own record in Forge KVS, which users cannot edit; the label and the `clockproof-result` issue property only mirror it |
| Context | Teamwork Graph API (`read:graph:issue:jira`, `read:graph:user:atlassian`) | Linked work and the reporter's other returns, asked as the user |
| Registry | Forge KVS | Enrolled keys per vehicle and the last record anchored, which is how an older copy (ROLLBACK) or a rewritten history (FORK) is caught |
| Agent | `rovo:agent` + three read-only `action`s | `verify-evidence` returns the stored verdict and findings (it never runs a check itself); `explain-record` reads one signed record; `list-returns` lists checked returns and the total under-billed |
| MCP | `rovo:mcp` | The same three read-only actions as tools for outside AI clients, for example a remarketing analyst checking a batch of returned cars from their own AI assistant before they go to auction. Tested with Claude Code: all three tools called and the answers matched the panel. [`skills/clockproof-mileage/SKILL.md`](skills/clockproof-mileage/SKILL.md) tells an outside agent when to call each tool and how to connect |

The agent checks that the person asking can see the ticket (as that user) before it returns anything, and the work item key comes from the prompt or context, never from the model's own guess. The app calls no LLM itself.

## Architecture

```mermaid
flowchart TD
    T["Return ticket: created, edited, file attached"] --> TR["Forge trigger"]

    subgraph CODE["Decides: plain code, no AI"]
        TR --> V["Verifier<br/>signed history: Ed25519, BLAKE2b<br/>readings cross-checked"]
        V <--> KVS[("Forge KVS<br/>enrolled keys, anchors, results")]
        V --> F["Verdict field, hold, cash figure"]
    end

    subgraph SEE["People act on it"]
        P["Mileage evidence panel"]
        G["Returns at risk page"]
        WV["Workflow validator:<br/>no release until the hold is resolved"]
    end

    subgraph AI["AI explains: read-only"]
        AU["Automation:<br/>verdict changed"] --> AG["Return Mileage Analyst<br/>(Rovo agent)"]
        AG --> AC["Actions: verify-evidence,<br/>explain-record, list-returns"]
        AG --> CM["Internal comment"]
        MCP["Rovo MCP"] --> AC
    end

    F --> P
    F --> WV
    KVS --> G
    KVS --> WV
    TG["Teamwork Graph:<br/>reporter's other returns"] --> P
    F -- "verdict changed" --> AU
    AC -- "reads, as the user" --> KVS
    EXT["Outside AI client<br/>(e.g. Claude Code)"] -- "OAuth" --> MCP
```

Plain code decides the verdict and the money. The agent and outside AI clients can only read
what the verifier wrote, and every read checks, as the asking user, that they can see the ticket.

## Run, test, deploy

```sh
npm install
npm test                                  # 95 tests: verifier vectors, cash, verdicts, holds, enrolment, states, listing, desk filters, real-data sample
npm run backtest:sample                   # 200 real MOT pairs, each checked against its recorded verdict
./node_modules/.bin/forge deploy -e development
./node_modules/.bin/forge install -e development
```

`tools/make-vectors.py` and `tools/make-demo.py` regenerate the test vectors and the demo data (they need PyNaCl and Clockproof's `cp-verify.py`).

## Signed history format

Clockproof format v1: an 8-byte magic `CLKPRF01`, the 32-byte Ed25519 public key, then 192-byte records (a 128-byte body plus a 64-byte signature). Each record's body carries the BLAKE2b-256 hash of the previous body, so removing, reordering or editing any record breaks the chain at that point. Record types include GENESIS, odometer checkpoints, BLOCKER_SUSPECT, TAMPER_ATTEMPT and SENSOR_MISMATCH.

## Privacy, licence, support

- **Privacy:** the app stores verification results (with any hold resolution's reason and time), enrolled vehicle keys and one setting in Forge app storage, stores no names, emails or account IDs, and sends nothing outside Atlassian (no egress). Details in [PRIVACY.md](PRIVACY.md).
- **Licence:** [MIT](LICENSE).
- **Support:** [open an issue on GitHub](https://github.com/4KInc/clockproof-desk/issues).
