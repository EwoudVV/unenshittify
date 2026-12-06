import { defineEnvVars } from '@sveltejs/kit/env';

// empty or missing both mean "not set"
const optional = (value: string | undefined) => (value ? value : undefined);

export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'PostgreSQL connection string for Prisma',
		schema: optional
	},
	BACKEND_API_KEY: {
		description: 'secret key protecting /api/tickets and /api/members backend endpoints',
		schema: optional
	},
	SLACK_BOT_TOKEN: {
		description:
			'bot token (xoxb-...) of the unenshittify slack app. powers rsvp invites and support tickets',
		schema: optional
	},
	SLACK_SIGNING_SECRET: {
		description: 'slack signing secret used to verify webhook requests and bolt events',
		schema: optional
	},
	SLACK_APP_TOKEN: {
		description:
			'slack app-level token (xapp-..., connections:write scope). runs the bot in socket mode, which production uses',
		schema: optional
	},
	SLACK_CHANNEL_ID: {
		description: 'the channel people get added to after they rsvp. defaults to #unenshittify',
		schema: (value) => optional(value) ?? 'C0CLFFLE84B'
	},
	SLACK_HELP_CHANNEL_ID: {
		description:
			'#unenshittify-help channel id where top-level user messages create support tickets',
		schema: optional
	},
	SLACK_TICKETS_CHANNEL_ID: {
		description: 'private #unenshittify-tickets channel id where open ticket cards are posted',
		schema: optional
	},
	SLACK_STAFF_CHANNEL_ID: {
		description: 'private team channel. everyone in it counts as support staff for wipey',
		schema: (value) => optional(value) ?? 'C0CLYDJGRB8'
	},
	SLACK_WORKSPACE_URL: {
		description: 'base slack workspace url used to build thread links',
		schema: (value) => (optional(value) ?? 'https://hackclub.slack.com').replace(/\/+$/, '')
	},
	INITIAL_STAFF_IDS: {
		description: 'comma-separated slack user ids seeded into team_members as admin+support on boot',
		schema: optional
	},
	DOCS_URL: {
		description: 'docs url linked inside the help-channel confirmation message',
		schema: (value) => optional(value) ?? 'https://unenshittify.duck.hackclub.app/docs'
	},
	RSVP_DATA_DIR: {
		description: 'optional folder containing legacy rsvps.json to import into postgres',
		schema: (value) => optional(value) ?? '.data'
	},
	HCA_CLIENT_ID: {
		description: 'client id of the "unenshittify" app on hack club auth. login is off without it',
		schema: optional
	},
	HCA_CLIENT_SECRET: {
		description: 'client secret of the same app. login is off without it',
		schema: optional
	},
	HCA_URL: {
		description: 'hack club auth itself. only change it to test against a fake server',
		schema: (value) => (optional(value) ?? 'https://auth.hackclub.com').replace(/\/+$/, '')
	}
});
