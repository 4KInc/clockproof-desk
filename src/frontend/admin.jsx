// Admin page (Jira settings → Apps → Clockproof Desk): Get started and Vehicles.
import React from 'react';
import ForgeReconciler, { Box, Tab, TabList, TabPanel, Tabs } from '@forge/react';
import { GetStarted } from './getStarted.jsx';
import { Vehicles } from './vehicles.jsx';

function App() {
  return (
    <Tabs id="admin">
      <TabList>
        <Tab>Get started</Tab>
        <Tab>Vehicles</Tab>
      </TabList>
      <TabPanel><Box paddingBlock="space.200"><GetStarted /></Box></TabPanel>
      <TabPanel><Box paddingBlock="space.200"><Vehicles /></Box></TabPanel>
    </Tabs>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
