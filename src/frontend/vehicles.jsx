// Vehicles (admins only): enrol a real car's public key, record its registry anchor, list and
// remove enrolled vehicles. Every change re-checks that vehicle's open return tickets.
import React, { useEffect, useState } from 'react';
import {
  Box, Button, Checkbox, DynamicTable, FilePicker, Heading, Inline, Label, Lozenge, SectionMessage, Select, Spinner, Stack, Strong, Text, Textfield, Em, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const WIDE = xcss({ width: '560px', maxWidth: '100%' });
const when = (iso) => (iso ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)) : '—');

function Rechecked({ list }) {
  if (!list) return null;
  if (!list.length) return <Text><Em>Saved. No open return tickets name this vehicle, so nothing was re-checked.</Em></Text>;
  return <Text><Em>{`Saved and re-checked: ${list.map((x) => `${x.key} → ${x.verdict}`).join(' · ')}`}</Em></Text>;
}

function Enrol({ onDone }) {
  const [vin, setVin] = useState('');
  const [key, setKey] = useState('');
  const [fromFile, setFromFile] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);

  const readFile = async (files) => {
    setError(null); setFromFile(null); setConfirmed(false);
    if (!files?.length) return;
    try { setFromFile(await invoke('readCpx', { file: files[0] })); } catch (e) { setError(e.message); }
  };
  const save = async () => {
    setBusy(true); setError(null); setDone(null);
    try {
      const r = await invoke('enrolVehicle', { vin, keyHex: fromFile ? fromFile.keyHex : key });
      setDone(r.rechecked); setFromFile(null); setConfirmed(false); onDone(r);
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const ready = vin.trim() && (fromFile ? confirmed : key.trim());
  return (
    <Stack space="space.100">
      <Heading as="h3">Enrol a vehicle</Heading>
      <Text>A signed history counts only if its key is enrolled for that vehicle. Type the vehicle's Ed25519 public key as given by its maker or telematics provider, or read it from a signed history file and compare it with theirs.</Text>
      <Box xcss={WIDE}><Label labelFor="ev">VIN (17 characters, no I, O or Q)</Label><Textfield id="ev" defaultValue="" onChange={(e) => setVin(e.target.value)} /></Box>
      {!fromFile && <Box xcss={WIDE}><Label labelFor="ek">Public key (64 hex characters, or base64)</Label><Textfield id="ek" defaultValue="" onChange={(e) => setKey(e.target.value)} /></Box>}
      <Box xcss={WIDE}><FilePicker label="Or read the key from a .cpx signed history" description="The file is read once and not stored." onChange={readFile} /></Box>
      {fromFile && (
        <SectionMessage appearance="warning" title="Compare this key before saving">
          <Stack space="space.100">
            <Text>{`Key in ${fromFile.name}: `}<Strong>{fromFile.fingerprint}</Strong></Text>
            <Text>Anyone can make a file with any key in it. Enrol it only if it matches, digit for digit, the key the car's maker or telematics provider gives you for this VIN.</Text>
            {!fromFile.verifies && <Text><Em>{`Note: ${fromFile.problem}`}</Em></Text>}
            <Checkbox label="The key matches the one from the maker or telematics provider" isChecked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            <Inline><Button appearance="subtle" onClick={() => { setFromFile(null); setConfirmed(false); }}>Type the key instead</Button></Inline>
          </Stack>
        </SectionMessage>
      )}
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      <Inline><Button appearance="primary" isDisabled={busy || !ready} onClick={save}>{busy ? 'Enrolling…' : 'Enrol vehicle'}</Button></Inline>
      <Rechecked list={done} />
    </Stack>
  );
}

function Anchor({ vehicles, onDone }) {
  const [vehicle, setVehicle] = useState(null);
  const [seq, setSeq] = useState('');
  const [hash, setHash] = useState('');
  const [file, setFile] = useState(null);
  const [read, setRead] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const options = vehicles.map((v) => ({ label: `${v.vin || 'no VIN'} · key ${v.fingerprint.slice(0, 19)}…`, value: v.keyHex }));

  const pick = async (files) => {
    setError(null); setFile(null); setRead(null);
    if (!files?.length) return;
    try { const r = await invoke('readCpx', { file: files[0] }); setFile(files[0]); setRead(r); } catch (e) { setError(e.message); }
  };
  const save = async () => {
    setBusy(true); setError(null); setDone(null);
    try {
      const r = await invoke('recordAnchor', file
        ? { keyHex: vehicle.value, file, seq: seq.trim() === '' ? undefined : seq }
        : { keyHex: vehicle.value, seq, hash });
      setDone(r.rechecked); onDone(r);
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  if (!vehicles.length) return (
    <Stack space="space.100"><Heading as="h3">Record an anchor</Heading><Text>Enrol a vehicle first; an anchor belongs to an enrolled key.</Text></Stack>
  );
  return (
    <Stack space="space.100">
      <Heading as="h3">Record an anchor</Heading>
      <Text>An anchor is a record the registry or telematics provider has already seen: its index and the BLAKE2b-256 hash of its body. With an anchor, an older copy of the history (ROLLBACK) or one rewritten after that record (FORK) is caught.</Text>
      <Box xcss={WIDE}><Label labelFor="av">Vehicle</Label><Select inputId="av" options={options} value={vehicle} onChange={setVehicle} placeholder="Pick an enrolled vehicle" /></Box>
      <Box xcss={WIDE}><Label labelFor="as">{file ? 'Record index (leave empty for the last record)' : 'Record index'}</Label><Textfield id="as" defaultValue="" onChange={(e) => setSeq(e.target.value)} /></Box>
      {!file && <Box xcss={WIDE}><Label labelFor="ah">Record hash (64 hex characters, BLAKE2b-256)</Label><Textfield id="ah" defaultValue="" onChange={(e) => setHash(e.target.value)} /></Box>}
      <Box xcss={WIDE}><FilePicker label="Or take the anchor from a .cpx you trust" description="The file is verified with its own key; the record's hash is taken from it." onChange={pick} /></Box>
      {read && (
        <SectionMessage appearance="warning" title="An anchor is only as trustworthy as its source">
          <Text>{`${read.name}: ${read.verifies ? `${read.records} records, every signature checks out; the last is record ${read.lastSeq}` : read.problem}. Use a file only if it came from the registry or provider, not from the customer whose car it is.`}</Text>
        </SectionMessage>
      )}
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      <Inline><Button appearance="primary" isDisabled={busy || !vehicle || (!file && (!seq.trim() || !hash.trim())) || (file && read && !read.verifies)} onClick={save}>{busy ? 'Recording…' : 'Record anchor'}</Button></Inline>
      <Rechecked list={done} />
    </Stack>
  );
}

export function Vehicles() {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [removed, setRemoved] = useState(null);
  const load = async () => { try { setState(await invoke('getVehicles')); } catch (e) { setError(e.message); } };
  useEffect(() => { load(); }, []);
  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!state) return <Spinner label="Loading vehicles" />;

  const remove = async (keyHex) => {
    try { const r = await invoke('removeVehicle', { keyHex }); setState(r); setRemoved(r.rechecked); setConfirm(null); } catch (e) { setError(e.message); }
  };
  const rows = state.vehicles.map((v) => ({
    key: v.keyHex,
    cells: [
      { key: 'v', content: <Stack><Strong>{v.vin || '—'}</Strong>{v.source === 'demo' ? <Lozenge>SAMPLE DATA</Lozenge> : null}</Stack> },
      { key: 'f', content: <Text>{v.fingerprint}</Text> },
      { key: 'a', content: v.anchoredSeq === null ? 'none' : `record ${v.anchoredSeq}` },
      { key: 'e', content: when(v.enrolledAt) },
      { key: 'x', content: confirm === v.keyHex
        ? <Inline space="space.050"><Button appearance="danger" onClick={() => remove(v.keyHex)}>Remove</Button><Button appearance="subtle" onClick={() => setConfirm(null)}>Keep</Button></Inline>
        : <Button appearance="subtle" onClick={() => setConfirm(v.keyHex)}>Remove…</Button> },
    ],
  }));
  return (
    <Stack space="space.300">
      <Stack space="space.100">
        <Heading as="h3">Enrolled vehicles</Heading>
        {rows.length
          ? <DynamicTable head={{ cells: [{ key: 'v', content: 'Vehicle' }, { key: 'f', content: 'Public key' }, { key: 'a', content: 'Anchored' }, { key: 'e', content: 'Enrolled' }, { key: 'x', content: '' }] }} rows={rows} />
          : <Text>No vehicles enrolled yet. Without an enrolled key, a signed history is reported as UNKNOWN KEY and set aside; readings files are still checked. Loading the demo enrols the six sample vehicles.</Text>}
        {confirm && <Text><Em>Removing the key means signed histories with it no longer count for that vehicle; its open returns are checked again.</Em></Text>}
        <Rechecked list={removed} />
      </Stack>
      <Enrol onDone={setState} />
      <Anchor vehicles={state.vehicles} onDone={setState} />
    </Stack>
  );
}
