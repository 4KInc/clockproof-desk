# Clockproof Desk privacy policy

Last updated: 21 December 2026

Clockproof Desk is an Atlassian Forge app for Jira Service Management. This page explains what it reads, what it stores, and where that data stays.

## What the app reads

- The vehicle-return work items in your site: their summary, the app's own fields (vehicle VIN, return reading, return date, mileage allowance, rate per km) and their attachments (signed history `.cpx` files and readings `.csv` files).
- Whether the person using the panel, the admin page or the Rovo agent can see the work item or administer the site. This check runs as that person, through Jira's own permissions.

## What the app stores

All storage is Forge app storage (Forge KVS) inside Atlassian's platform, in your site's installation:

- **Verification results**, one per work item: the verdict, the findings, the readings timeline, the cash figure and the hold. When a person resolves a hold, the app keeps the reason they picked, any note they typed, the time, and the ID of the internal comment it posted. It does not keep their name or account ID.
- **Enrolled vehicle keys**: each vehicle's VIN, the public key of its signed history and the last record anchored.
- **Settings**: the currency for the cash figure.

The app also writes back to Jira: the read-only *Mileage verdict* field, the `clockproof-hold` label, and an issue property `clockproof-result` holding the hold state (verdict, whether the car is held, and any resolution's reason, note, time and comment ID). When a person resolves a hold, the app posts an internal comment in their name, as them (Jira records who wrote it); the Returns at risk page reads the comment's author from Jira when it shows who resolved a hold.

The app does not store Atlassian account IDs, names or email addresses, and it does not track usage.

When the issue panel is open, the app reads from Teamwork Graph, as the viewing user, the work item's linked work, its reporter (name and account ID) and that reporter's other work items, and shows the reporter's name in the panel. None of this is stored.

## Where data goes

Nowhere outside Atlassian. The app has no external network access (no egress), calls no third-party services, and calls no AI model itself. The optional Return Mileage Analyst runs on Atlassian Rovo, under your site's Rovo settings and Atlassian's own terms. It reads results through the app's read-only actions and changes nothing.

## Retention and deletion

Data stays in app storage until the app is uninstalled. Atlassian then deletes the app's storage according to the Forge platform's data retention rules. Fields, labels and comments written to Jira stay part of your Jira data.

## Contact

Questions or requests: [open an issue on GitHub](https://github.com/4KInc/clockproof-desk/issues).
