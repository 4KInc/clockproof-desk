// Issue panel: the headline verdict, the cash figure, the reasons with their sources,
// the readings timeline, a draft decision, and a small form for the return details.
// Works without Rovo.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, DatePicker, DynamicTable, Heading, Inline, Label, Lozenge, SectionMessage,
  Select, Spinner, Stack, Strong, Text, TextArea, Textfield, Em,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { LOZENGE, meaningOf } from './verdicts.js';

const TIER = { A: 'A · signed', B: 'B · trusted', C: 'C · document', R: 'Return' };
// Spelled-out month so no reader confuses day and month: "7 Dec 2026, 08:13 UTC".
const checkedLabel = (iso) => new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
}).format(new Date(iso));
const km = (n) => (n === null || n === undefined ? '—' : new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format(n));

function draftDecision(r) {
  if (!r) return '';
  const lines = [`Decision for ${r.key}: ${r.verdict}.`];
  if (r.cash?.line) lines.push(r.cash.line);
  const cite = r.reasons.filter((x) => x.code !== 'UNREADABLE').slice(0, 3)
    .map((x) => `- ${x.code} (${TIER[x.tier] || x.tier}, ${x.file || x.source}${x.seq !== undefined ? `, record ${x.seq}` : ''}): ${x.detail}`);
  lines.push(...cite);
  lines.push(`Next step: ${r.nextStep}`);
  lines.push('Checked by Clockproof Desk; decision by the analyst.');
  return lines.join('\n');
}

function Details({ issue, onSaved }) {
  const [v, setV] = useState({
    vin: issue.vin || '', returnKm: issue.returnKm ?? '', returnDate: issue.returnDate || '',
    allowanceKm: issue.allowanceKm ?? '', rate: issue.rate ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => { const value = e.target.value; setV((cur) => ({ ...cur, [k]: value })); };
  const save = async () => {
    setSaving(true); setError(null);
    try { onSaved(await invoke('saveDetails', v)); } catch (e) { setError(e.message); }
    setSaving(false);
  };
  return (
    <Stack space="space.100">
      <Heading as="h4">Return details</Heading>
      <Inline space="space.100" shouldWrap>
        <Box><Label labelFor="vin">Vehicle (VIN)</Label><Textfield id="vin" defaultValue={v.vin} onChange={set('vin')} /></Box>
        <Box><Label labelFor="rk">Return reading (km)</Label><Textfield id="rk" type="number" defaultValue={String(v.returnKm)} onChange={set('returnKm')} /></Box>
        <Box><Label labelFor="rd">Return date</Label><DatePicker id="rd" value={v.returnDate} onChange={(d) => setV((cur) => ({ ...cur, returnDate: d }))} /></Box>
        <Box><Label labelFor="al">Contract allowance (km)</Label><Textfield id="al" type="number" defaultValue={String(v.allowanceKm)} onChange={set('allowanceKm')} /></Box>
        <Box><Label labelFor="rt">Excess rate per km</Label><Textfield id="rt" type="number" defaultValue={String(v.rate)} onChange={set('rate')} /></Box>
      </Inline>
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      <Inline><Button appearance="primary" isDisabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save and verify'}</Button></Inline>
    </Stack>
  );
}

// The release hold: on hold (with Resolve hold for people who can edit), or resolved with the
// reason. Resolving never changes the verdict.
function HoldSection({ hold, reasons, canEdit, onResolved }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  if (!hold?.hold) return null;
  if (hold.resolved) {
    const r = hold.resolved;
    const why = r.reason === 'Other' ? r.note : `${r.reason}${r.note ? ` (${r.note})` : ''}`;
    return (
      <SectionMessage appearance="success" title="Hold resolved">
        <Text>{`Resolved ${checkedLabel(r.at)}: ${why}. The verdict is unchanged; the internal comment names who resolved it. New evidence with a different outcome puts the car on hold again.`}</Text>
      </SectionMessage>
    );
  }
  const save = async () => {
    setSaving(true); setError(null);
    try { await invoke('resolveHold', { reason: reason?.value, note }); setOpen(false); onResolved(); } catch (e) { setError(e.message); }
    setSaving(false);
  };
  return (
    <SectionMessage appearance="error" title="On hold: release refused">
      <Stack space="space.100">
        <Text>{`On hold${hold.heldAt ? ` since ${checkedLabel(hold.heldAt)}` : ''}. With the Clockproof validator on the workflow, the release transition is refused until a person resolves the hold with a reason. Removing the clockproof-hold label does not release the car.`}</Text>
        {!canEdit && <Text><Em>Only people who can edit this work item can resolve the hold.</Em></Text>}
        {canEdit && !open && <Inline><Button onClick={() => setOpen(true)}>Resolve hold</Button></Inline>}
        {canEdit && open && (
          <Stack space="space.100">
            <Box><Label labelFor="hr">Reason</Label><Select inputId="hr" options={reasons.map((x) => ({ label: x, value: x }))} value={reason} onChange={setReason} placeholder="Pick a reason" /></Box>
            <Box><Label labelFor="hn">{reason?.value === 'Other' ? 'Why (required)' : 'Note (optional)'}</Label><TextArea id="hn" defaultValue="" onChange={(e) => setNote(e.target.value)} resize="vertical" /></Box>
            {error && <Text><Strong>{error}</Strong></Text>}
            <Inline space="space.100">
              <Button appearance="primary" isDisabled={saving || !reason || (reason.value === 'Other' && !note.trim())} onClick={save}>{saving ? 'Resolving…' : 'Resolve hold'}</Button>
              <Button appearance="subtle" onClick={() => { setOpen(false); setError(null); }}>Cancel</Button>
            </Inline>
            <Text><Em>The reason and time are kept with the result, an internal comment names you, and the label comes off. The verdict does not change.</Em></Text>
          </Stack>
        )}
      </Stack>
    </SectionMessage>
  );
}

// Teamwork Graph: linked work and the reporter's other returns, with their verdicts.
function GraphContext() {
  const [g, setG] = useState(null);
  useEffect(() => { invoke('getGraphContext').then(setG).catch((e) => setG({ error: e.message })); }, []);
  if (!g) return <Spinner size="small" label="Reading Teamwork Graph" />;
  if (g.error) return <Text><Em>{g.error}</Em></Text>;
  const row = (x) => `${x.key || x.issueId}${x.verdict ? ` · ${x.verdict}` : ''}${x.amount ? ` · at least ${x.amount}` : ''}${x.onHold ? ' · on hold' : x.holdResolved ? ' · hold resolved' : ''}${x.status ? ` · ${x.status}` : ''}`;
  return (
    <Stack space="space.050">
      {g.reporterReturns.length
        ? <Text>{`${g.reporter?.name || 'The reporter'} raised ${g.reporterReturns.length} other checked return${g.reporterReturns.length === 1 ? '' : 's'}`}{g.onHold ? <Strong>{`, ${g.onHold} on hold`}</Strong> : null}{'.'}</Text>
        : <Text>No other checked returns from this reporter.</Text>}
      {g.reporterReturns.slice(0, 6).map((x) => <Text key={`r${x.issueId}`}>{row(x)}</Text>)}
      {g.linked.length ? <Text><Strong>Linked work</Strong></Text> : null}
      {g.linked.slice(0, 6).map((x) => <Text key={`l${x.issueId}`}>{`${row(x)}${x.summary ? ` · ${x.summary}` : ''}`}</Text>)}
      <Text><Em>From Teamwork Graph, showing only what you can see. The verdict above does not depend on it.</Em></Text>
    </Stack>
  );
}

function App() {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showDraft, setShowDraft] = useState(false);
  const [showChain, setShowChain] = useState(false);

  const load = async () => {
    try { setState(await invoke('getState')); } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);

  const reverify = async () => {
    setBusy(true);
    try { await invoke('reverify'); await load(); } catch (e) { setError(e.message); }
    setBusy(false);
  };

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!state) return <Spinner label="Loading mileage evidence" />;
  const { issue, result } = state;
  const r = result && !result.skipped ? result : null;

  if (!r) {
    return (
      <Stack space="space.200">
        <Text>Not checked yet. Enter the return details, then attach the mileage evidence: a signed history
          (<Strong>.cpx</Strong>) and/or a readings file (<Strong>.csv</Strong> with date, odometer_km, tier, source).</Text>
        <Details issue={issue} onSaved={() => load()} />
      </Stack>
    );
  }

  const reasonRows = r.reasons.map((x, i) => ({
    key: `r${i}`,
    cells: [
      { key: 'c', content: <Strong>{x.code}</Strong> },
      { key: 's', content: <Stack><Text>{`${x.file || x.source}${x.seq !== undefined ? ` · record ${x.seq}` : ''}`}</Text><Text><Em>{TIER[x.tier] || x.tier}</Em></Text></Stack> },
      { key: 'd', content: x.detail },
    ],
  }));
  const readingRows = r.timeline.map((t, i) => ({
    key: `t${i}`,
    cells: [
      { key: 'd', content: t.date || '—' },
      { key: 'k', content: km(t.km) },
      { key: 't', content: TIER[t.tier] || t.tier },
      { key: 's', content: t.source },
    ],
  }));

  return (
    <Stack space="space.200">
      <Stack space="space.050">
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance={LOZENGE[r.verdict] || 'default'} isBold>{r.verdict}</Lozenge>
          <Text>{meaningOf(r.verdict, r.cash?.clerical)}</Text>
        </Inline>
        <Text><Strong>Next step:</Strong> {r.nextStep}</Text>
      </Stack>

      {r.cash?.line && (
        <SectionMessage appearance={r.cash.underKm > 0 ? 'warning' : 'information'} title={r.cash.underKm > 0 ? `At least ${r.cash.amount} under-billed` : (r.cash.clerical ? 'Check the reading first' : 'Resale risk')}>
          <Text>{r.cash.line}</Text>
        </SectionMessage>
      )}

      <HoldSection hold={state.hold} reasons={state.resolveReasons || []} canEdit={state.canEdit} onResolved={load} />

      <Text>Return reading <Strong>{km(r.returnKm)} km</Strong> · true distance at least <Strong>{km(r.trueKmLowerBound)} km</Strong>
        {issue.allowanceKm !== null ? <> · allowance {km(issue.allowanceKm)} km</> : null}</Text>

      <Heading as="h4">Why</Heading>
      {reasonRows.length
        ? <DynamicTable head={{ cells: [{ key: 'c', content: 'Finding', width: 22 }, { key: 's', content: 'Source', width: 30 }, { key: 'd', content: 'Detail', width: 48 }] }} rows={reasonRows} />
        : <Text>All readings agree. Nothing was found that contradicts the return reading.</Text>}

      <Heading as="h4">Readings</Heading>
      <DynamicTable head={{ cells: [{ key: 'd', content: 'Date' }, { key: 'k', content: 'km' }, { key: 't', content: 'Tier' }, { key: 's', content: 'Source' }] }} rows={readingRows} />

      {(r.chains || []).some((c) => c.events?.length) ? (
        <Inline><Button appearance="subtle" onClick={() => setShowChain(!showChain)}>{showChain ? 'Hide signed history records' : 'Show signed history records'}</Button></Inline>
      ) : null}
      {showChain && (r.chains || []).filter((c) => c.events?.length).map((c) => (
        <Stack key={c.source} space="space.050">
          <Heading as="h5">Signed history {c.source}: {c.status}, {c.records} records</Heading>
          {c.events.filter((e) => e.type !== 'GENESIS').slice(0, 8).map((e) => (
            <Text key={e.seq}>Record {e.seq} · {e.type} · {km(e.km)} km · {e.detail}</Text>
          ))}
        </Stack>
      ))}

      {r.ignored?.length ? <Text><Em>Not used: {r.ignored.join(', ')}</Em></Text> : null}

      <Heading as="h4">Across Jira</Heading>
      <GraphContext />

      <Inline space="space.100" shouldWrap>
        <Button onClick={() => setShowDraft(!showDraft)}>{showDraft ? 'Hide draft decision' : 'Draft decision'}</Button>
        <Button onClick={reverify} isDisabled={busy}>{busy ? 'Checking…' : 'Re-verify'}</Button>
        {state.canEdit && <Button appearance="subtle" onClick={() => setEditing(!editing)}>{editing ? 'Close details' : 'Edit return details'}</Button>}
      </Inline>
      {showDraft && <TextArea isReadOnly value={draftDecision(r)} resize="vertical" minimumRows={6} />}
      {editing && <Details issue={issue} onSaved={() => { setEditing(false); load(); }} />}
      <Text><Em>Checked {checkedLabel(r.checkedAt)} · same evidence, same verdict, every time.</Em></Text>
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
