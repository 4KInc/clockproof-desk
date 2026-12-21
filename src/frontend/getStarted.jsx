// Get started: the demo loader, currency, Automation and workflow set-up, and a pointer to Vehicles.
// Used by the admin page and by the Get started tab of the Apps menu page.
import React, { useEffect, useState } from 'react';
import {
  Box, Button, DynamicTable, Heading, Inline, Label, Lozenge, SectionMessage, Select, Spinner, Stack, Strong, Text, Textfield, Em, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { STATE_TEXT } from '../core/states.js';

// Wide enough for "Project name (KEY) · service" on one line.
const PICKER = xcss({ width: '360px', maxWidth: '100%' });

export function GetStarted({ onLoaded }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [project, setProject] = useState(null);
  const [currency, setCurrency] = useState('EUR');
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(null);

  const refresh = async () => {
    try {
      const s = await invoke('getAdminState');
      setState(s);
      setCurrency(s.settings.currency);
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { refresh(); }, []);

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!state) return <Spinner label="Loading" />;

  const options = state.projects.map((p) => ({ label: `${p.name} (${p.key})${p.type === 'service_desk' ? ' · service' : ''}`, value: p.id }));

  const load = async () => {
    setLoading(true); setLoaded(null); setError(null);
    const done = [];
    try {
      for (let index = 0; index < state.demoCount; index++) {
        done.push(await invoke('loadDemoCase', { projectId: project.value, index }));
        setLoaded([...done]);
      }
      await refresh();
      if (onLoaded) onLoaded();
    } catch (e) { setError(e.message); }
    setLoading(false);
  };

  return (
    <Stack space="space.300">
      <Text>Checks the mileage evidence on vehicle-return tickets and gives one verdict per ticket, with a cash figure when a rollback or a mileage blocker is suspected.</Text>

      <Stack space="space.100">
        <Heading as="h3">1. Load the demo returns</Heading>
        <Text>Creates six return tickets in the project you pick, with sample evidence attached. <Em>All of it is sample data.</Em></Text>
        <Inline space="space.100" alignBlock="end">
          <Box xcss={PICKER}><Stack><Label labelFor="p">Project</Label><Select inputId="p" options={options} value={project} onChange={setProject} placeholder="Pick a project" /></Stack></Box>
          <Button appearance="primary" isDisabled={!project || loading} onClick={load}>{loading ? `Loading ${(loaded?.length || 0) + 1} of ${state.demoCount}…` : 'Load demo returns'}</Button>
        </Inline>
        {loaded && (
          <DynamicTable
            head={{ cells: [{ key: 'k', content: 'Ticket' }, { key: 'e', content: 'Expected' }, { key: 'v', content: 'Verdict' }] }}
            rows={loaded.map((x) => ({ key: x.key, cells: [
              { key: 'k', content: x.key }, { key: 'e', content: x.expected },
              { key: 'v', content: <Lozenge appearance={x.verdict === x.expected ? 'success' : 'removed'}>{x.verdict}</Lozenge> },
            ] }))}
          />
        )}
      </Stack>

      <Stack space="space.100">
        <Heading as="h3">2. Currency</Heading>
        <Inline space="space.100" alignBlock="end">
          <Stack><Label labelFor="c">Currency for the cash figure</Label><Textfield id="c" value={currency} onChange={(e) => setCurrency(e.target.value)} /></Stack>
          <Button onClick={async () => { try { await invoke('saveSettings', { currency }); await refresh(); } catch (e) { setError(e.message); } }}>Save</Button>
        </Inline>
      </Stack>

      <Stack space="space.100">
        <Heading as="h3">3. Let the agent explain each new return (optional)</Heading>
        <Text>In the project: Space settings → Automation → Create flow. Trigger <Strong>Field value changed</Strong> → field <Strong>Mileage verdict</Strong>. Action <Strong>Use agent</Strong> → <Strong>Return Mileage Analyst</Strong>, prompt: <Strong>{'Explain the mileage verdict on {{issue.key}}.'}</Strong> Action <Strong>Comment on work item</Strong> with <Strong>{'{{agentResponse}}'}</Strong>, visibility internal, and untick <Strong>Prevent duplicates</Strong> so every new verdict gets its own note. The first time, Jira asks you to connect Automation to Rovo.</Text>
        <Text><Em>{STATE_TEXT.noRovo}</Em></Text>
      </Stack>

      <Stack space="space.100">
        <Heading as="h3">4. Stop a held car being released (optional)</Heading>
        <Text>In the project: Space settings → Workflows → Edit workflow. Pick the transition that releases a car (for example <Strong>Done</Strong> or <Strong>Resolve</Strong>) → Validate details → add <Strong>Clockproof hold blocks this transition</Strong> → Update workflow. While a return is ROLLBACK or BLOCKER SUSPECTED, that transition is refused with the reason.</Text>
      </Stack>

      <Stack space="space.100">
        <Heading as="h3">5. Enrol your own vehicles</Heading>
        <Text>{`A signed history counts only if its key is enrolled for that vehicle. ${state.enrolled.length ? `${state.enrolled.length} vehicle key${state.enrolled.length === 1 ? ' is' : 's are'} enrolled.` : 'No vehicle keys are enrolled yet; loading the demo enrols the sample vehicles.'} Enrol a real car's key and record its registry anchor in the `}<Strong>Vehicles</Strong> tab.</Text>
      </Stack>
    </Stack>
  );
}

