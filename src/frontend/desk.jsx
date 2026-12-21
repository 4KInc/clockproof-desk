// Apps → Clockproof Desk: the returns overview for the desk, and Get started for admins.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, DynamicTable, Heading, Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Strong, Tab, TabList, TabPanel, Tabs, Text, Em,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { GetStarted } from './getStarted.jsx';
import { Vehicles } from './vehicles.jsx';
import { STATE_TEXT } from '../core/states.js';
import { LOZENGE, MEANING } from './verdicts.js';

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

function Overview({ data }) {
  if (!data.checked) {
    return (
      <SectionMessage title="Nothing to show yet">
        <Text>{`${STATE_TEXT.noReturns}${data.isAdmin ? ' Load the sample returns from the Get started tab to see it working.' : ''}`}</Text>
      </SectionMessage>
    );
  }
  const total = data.underBilled.length ? data.underBilled.map((t) => t.amount).join(' + ') : null;
  return (
    <Stack space="space.200">
      <Inline space="space.300" shouldWrap>
        <Stack><Text>Under-billed, at least</Text><Heading as="h2">{total || '—'}</Heading></Stack>
        <Stack><Text>Cars on hold</Text><Heading as="h2">{`${data.onHold} of ${data.checked}`}</Heading></Stack>
        <Stack><Text>Holds resolved · released</Text><Heading as="h2">{`${data.holds?.resolved || 0} · ${data.holds?.released || 0}`}</Heading></Stack>
        <Stack><Text>Hidden distance on held cars</Text><Heading as="h2">{`${km(data.hiddenKm)} km`}</Heading></Stack>
      </Inline>
      <Stack space="space.050">
        {Object.entries(data.counts).filter(([, n]) => n).map(([v, n]) => (
          <Inline key={v} space="space.100" alignBlock="center">
            <Lozenge appearance={LOZENGE[v]}>{`${v} · ${n}`}</Lozenge>
            <Text>{MEANING[v]}</Text>
          </Inline>
        ))}
      </Stack>
      <DynamicTable
        head={{ cells: [
          { key: 't', content: 'Return' }, { key: 'v', content: 'Verdict' }, { key: 'h', content: 'Hold' }, { key: 'm', content: 'Under-billed' },
          { key: 'c', content: 'Vehicle' }, { key: 's', content: 'Status' }, { key: 'd', content: 'Checked' },
        ] }}
        rows={data.rows.map((r) => ({ key: r.issueId, cells: [
          { key: 't', content: <Stack><Link href={`/browse/${r.key}`}>{r.key}</Link><Text>{r.summary}</Text></Stack> },
          { key: 'v', content: <Lozenge appearance={LOZENGE[r.verdict]}>{r.verdict}</Lozenge> },
          { key: 'h', content: <HoldCell r={r} /> },
          { key: 'm', content: r.amount ? <Stack><Strong>{r.amount}</Strong><Text>{`${km(r.underBilledKm)} km`}</Text></Stack> : (r.hold && r.hiddenKm ? <Text>{`${km(r.hiddenKm)} km hidden, within allowance`}</Text> : '—') },
          { key: 'c', content: r.vin || '—' },
          { key: 's', content: r.status },
          { key: 'd', content: when(r.checkedAt) },
        ] }))}
        rowsPerPage={20}
      />
      <Text><Em>Amounts are lower bounds: the highest distance the evidence proves, over the contract allowance, at the contract rate. Only work items you can see are listed.</Em></Text>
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
