# Relay · LaunchHacks V

**Deadline 16 December 2026, 9 PM Eastern.** [Official rules](https://launchhacks-v.devpost.com/rules) · [Competition](https://launchhacks-v.devpost.com/)

## Ready for review

[Demo recording](docs/demo/Relay.mp4) · [Transcript](docs/demo/Relay.srt) · [Try Pulse](http://localhost:4180/#/pulse) · [Judge walkthrough](docs/JUDGES.md)

## Before recording

- [ ] Confirm eligibility. Identify code you personally wrote within the event window, run its tests and preserve its own commit. The AI-generated build alone does not meet the personal coding rule. See [contribution ideas](PERSONAL_TASKS.md).
- [ ] Review all changed and untracked files. Keep generated code attributed to Claude Code and OpenAI Codex separate from participant work.
- [ ] From the repository root run `npm run build`, `npm test` and `npm run test:e2e` after your edits. If the preview is already on port 4180, build first and use `RELAY_PREVIEW=1 npm run test:e2e`. Review [QA results](TEST_RESULTS.md) and [benchmark limitations](BENCHMARKS.md).
- [ ] Use a fresh browser profile and `npm run preview`. Open [the production preview](http://localhost:4180/). Keep the fictional Riverbend label in frame. The static preview supports demo mode. For live mode follow [DEPLOY.md](DEPLOY.md).

## Record and submit

- [ ] Review the [90-second recording](docs/demo/Relay.mp4). It has captions and no audio. Add your narration or record the [extended version](DEMO_SCRIPT.md). Check legibility and link permissions. Mention Codex assistance with the recording.
- [ ] Edit the [Devpost draft](SUBMISSION.md) in your own words. Resolve every bracketed prompt. Cite both AI tools, describe personal work, and label synthetic data and estimates. Remove internal notes and Q&A.
- [ ] Publish the reviewed repository with history using the [GitHub instructions](DEPLOY.md#publish-source-on-github). Test the source and video links signed out. Hosting is optional for the demo workflow.
- [ ] Select Best Solo only if you worked solo. Leave Adaption claims out of this build. See [integration status](docs/ADAPTION.md).
- [ ] Submit on Devpost before the deadline, reopen the entry and verify its submitted status, video, code link and attribution.

## Quick evidence

[Study setup](docs/screenshots/19-study-desktop.png) · [Discover](docs/screenshots/18-discover-desktop.png) · [Map](docs/screenshots/12-map-desktop.png) · [Business](docs/screenshots/14-business-desktop.png) · [Architecture](ARCHITECTURE.md) · [Privacy](SECURITY.md)
