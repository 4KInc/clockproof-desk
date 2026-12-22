// Apps → Clockproof Desk: the returns overview for the desk, and Get started for admins.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, ButtonGroup, DynamicTable, Heading, Inline, Link, Lozenge, SectionMessage, Select, Spinner, Stack, Strong, Tab, TabList, TabPanel, Tabs, Text, Textfield, Tooltip, Em, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { GetStarted } from './getStarted.jsx';
import { Vehicles } from './vehicles.jsx';
import { STATE_TEXT } from '../core/states.js';
import { LOZENGE, meaningOf } from './verdicts.js';
import { VIEWS, filterRows, needsList, needReason, viewCounts } from '../core/deskview.js';

const VERDICT_ORDER = ['ROLLBACK SUSPECTED', 'BLOCKER SUSPECTED', 'CHAIN VOID', 'INSUFFICIENT EVIDENCE', 'CONSISTENT, NOT PROVEN', 'SETTLED'];

const km = (n) => new Intl.NumberFormat('en-GB').format(n);
const when = (iso) => (iso ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '');

// Held, resolved (car not yet released) or released, with who resolved the hold and why.
function HoldCell({ r }) {
  if (!r.holdStage) return '—';
  if (r.holdStage === 'held') return <Lozenge appearance="removed">ON HOLD</Lozenge>;
  const why = r.resolved.reason === 'Other' ? r.resolved.note : r.resolved.reason;
  return (
    <Stack>
      <Lozenge appearance={r.holdStage === 'released' ? 'success' : 'inprogress'}>{r.holdStage === 'released' ? 'RESOLVED, RELEASED' : 'RESOLVED'}</Lozenge>
      <Text>{`${r.resolvedBy ? `${r.resolvedBy}: ` : ''}${why}`}</Text>
      <Text><Em>{when(r.resolved.at)}</Em></Text>
    </Stack>
  );
}

const BORDER = { held: 'color.border.danger', void: 'color.border.warning' };
const ITEM = (kind) => xcss({ borderInlineStartWidth: '3px', borderInlineStartStyle: 'solid', borderColor: BORDER[kind], paddingInlineStart: 'space.150', paddingBlock: 'space.075' });
const FIGURE = xcss({ width: '128px', flexShrink: 0 });
const GROW = xcss({ flexGrow: 1, flexShrink: 1, minWidth: '0px' });
const VERDICT_PICK = xcss({ width: '240px', maxWidth: '100%' });
const SEARCH = xcss({ width: '240px', maxWidth: '100%' });
const STAT = xcss({ minWidth: '150px' });

// The big figure on a needs-you item: the money, else the hidden distance, else what failed.
function figure(r) {
  if (r.amount) return [r.amount, 'under-billed, at least'];
  if (r.hiddenKm) return [`${km(r.hiddenKm)} km`, 'hidden'];
  return ['Void', 'signed history'];
}

function NeedsYou({ rows, onShowAll }) {
  const list = needsList(rows);
  return (
    <Stack space="space.150">
      <Heading size="medium">{list.length ? `${list.length} return${list.length === 1 ? '' : 's'} need${list.length === 1 ? 's' : ''} you` : 'Nothing needs you right now'}</Heading>
      {list.length === 0 && <Text>No car is on hold and no open return has a broken signed history.</Text>}
      {list.slice(0, 5).map((r) => {
        const [big, small] = figure(r);
        return (
          <Box key={`need-${r.issueId}`} xcss={ITEM(r.holdStage === 'held' ? 'held' : 'void')}>
            <Inline space="space.200" alignBlock="center">
              <Box xcss={FIGURE}><Stack space="space.0"><Heading size="medium">{big}</Heading><Text size="small">{small}</Text></Stack></Box>
              <Box xcss={GROW}>
                <Stack space="space.050">
                  <Inline space="space.100" alignBlock="center" shouldWrap>
                    <Lozenge appearance={LOZENGE[r.verdict]} isBold>{r.verdict}</Lozenge>
                    {r.holdStage === 'held' && <Lozenge appearance="removed">ON HOLD</Lozenge>}
                    {r.clerical && <Lozenge>CHECK THE READING</Lozenge>}
                  </Inline>
                  <Text><Link href={`/browse/${r.key}`}>{r.key}</Link> <Strong>{r.summary}</Strong></Text>
                  <Text size="small">{needReason(r)}</Text>
                </Stack>
              </Box>
            </Inline>
          </Box>
        );
      })}
      {list.length > 5 && <Inline><Button appearance="link" onClick={onShowAll}>{`Show all ${list.length} in the table`}</Button></Inline>}
    </Stack>
  );
}

function Overview({ data }) {
  const [view, setView] = useState('all');
  const [verdict, setVerdict] = useState(null);
  const [text, setText] = useState('');
  if (!data.checked) {
    return (
      <SectionMessage title="Nothing to show yet">
        <Text>{`${STATE_TEXT.noReturns}${data.isAdmin ? ' Load the sample returns from the Get started tab to see it working.' : ''}`}</Text>
      </SectionMessage>
    );
  }
  const total = data.underBilled.length ? data.underBilled.map((t) => t.amount).join(' + ') : null;
  const counts = viewCounts(data.rows);
  const shown = filterRows(data.rows, { view, verdict: verdict?.value || null, text });
  const verdictOptions = Object.entries(data.counts).filter(([, n]) => n).map(([v, n]) => ({ label: `${v} (${n})`, value: v }));
  return (
    <Stack space="space.300">
      <Inline space="space.400" shouldWrap>
        <Box xcss={STAT}><Stack space="space.0"><Text size="small">Under-billed, at least</Text><Heading size="large">{total || '—'}</Heading></Stack></Box>
        <Box xcss={STAT}><Stack space="space.0"><Text size="small">Cars on hold</Text><Heading size="large">{`${data.holds?.held ?? data.onHold}`}</Heading><Text size="small">{`of ${data.checked} checked returns`}</Text></Stack></Box>
        <Box xcss={STAT}><Stack space="space.0"><Text size="small">Hidden distance on held cars</Text><Heading size="large">{`${km(data.hiddenKm)} km`}</Heading></Stack></Box>
        <Box xcss={STAT}><Stack space="space.0"><Text size="small">Holds resolved</Text><Heading size="large">{`${data.holds?.resolved + data.holds?.released || 0}`}</Heading><Text size="small">{`${data.holds?.released || 0} released`}</Text></Stack></Box>
      </Inline>

      <NeedsYou rows={data.rows} onShowAll={() => setView('needs')} />

      <Stack space="space.150">
        <Heading size="small">All returns</Heading>
        <Inline space="space.200" alignBlock="end" spread="space-between" shouldWrap>
          <ButtonGroup label="Filter returns">
            {VIEWS.map(([k, label]) => (
              <Button key={k} spacing="compact" isSelected={view === k} onClick={() => setView(k)}>{`${label} ${counts[k]}`}</Button>
            ))}
          </ButtonGroup>
          <Inline space="space.150" alignBlock="end" shouldWrap>
            <Stack space="space.050">
              <Text size="small">Verdict</Text>
              <Box xcss={VERDICT_PICK}><Select isClearable options={verdictOptions} value={verdict} onChange={setVerdict} placeholder="All verdicts" /></Box>
            </Stack>
            <Stack space="space.050">
              <Text size="small">Search</Text>
              <Box xcss={SEARCH}><Textfield placeholder="Ticket, vehicle or summary" onChange={(e) => setText(e.target.value)} /></Box>
            </Stack>
          </Inline>
        </Inline>
        <DynamicTable
          head={{ cells: [
            { key: 't', content: 'Return', width: 30 }, { key: 'v', content: 'Verdict', width: 16, isSortable: true }, { key: 'h', content: 'Hold', width: 16 },
            { key: 'm', content: 'Under-billed', width: 12, isSortable: true }, { key: 'c', content: 'Vehicle', width: 12 }, { key: 'd', content: 'Checked', width: 14, isSortable: true },
          ] }}
          rows={shown.map((r) => ({ key: r.issueId, cells: [
            { key: `t${r.issueId}`, content: <Stack space="space.025"><Text><Link href={`/browse/${r.key}`}>{r.key}</Link> {r.status}</Text><Text size="small">{r.summary}</Text></Stack> },
            { key: VERDICT_ORDER.indexOf(r.verdict), content: <Tooltip content={meaningOf(r.verdict, r.clerical)}><Lozenge appearance={LOZENGE[r.verdict]}>{r.verdict}</Lozenge></Tooltip> },
            { key: `h${r.issueId}`, content: <HoldCell r={r} /> },
            { key: r.amountUnits, content: r.amount ? <Stack space="space.0"><Strong>{r.amount}</Strong><Text size="small">{`${km(r.underBilledKm)} km`}</Text></Stack> : (r.hold && r.hiddenKm ? <Text size="small">{`${km(r.hiddenKm)} km hidden, within allowance`}</Text> : '—') },
            { key: `c${r.issueId}`, content: <Text size="small">{r.vin || '—'}</Text> },
            { key: r.checkedAt || '', content: <Text size="small">{when(r.checkedAt)}</Text> },
          ] }))}
          rowsPerPage={20}
          emptyView={<Text>No returns match. Clear the search or pick another filter.</Text>}
        />
        <Text size="small"><Em>Hover a verdict to see what it means. Amounts are lower bounds: the highest distance the evidence proves, over the contract allowance, at the contract rate. Only work items you can see are listed.</Em></Text>
      </Stack>
    </Stack>
  );
}

function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const refresh = async () => {
    try { setData(await invoke('getOverview')); setError(null); } catch (e) { setError(e.message); }
  };
  useEffect(() => { refresh(); }, []);

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Spinner label="Loading returns" />;

  const overview = <Box paddingBlock="space.200"><Overview data={data} /></Box>;
  if (!data.isAdmin) return <Stack space="space.200"><Heading as="h2">Returns at risk</Heading>{overview}</Stack>;
  return (
    <Tabs id="desk" defaultSelected={data.checked ? 0 : 1}>
      <TabList>
        <Tab>Returns at risk</Tab>
        <Tab>Get started</Tab>
        <Tab>Vehicles</Tab>
      </TabList>
      <TabPanel>{overview}</TabPanel>
      <TabPanel><Box paddingBlock="space.200"><GetStarted onLoaded={refresh} /></Box></TabPanel>
      <TabPanel><Box paddingBlock="space.200"><Vehicles /></Box></TabPanel>
    </Tabs>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
