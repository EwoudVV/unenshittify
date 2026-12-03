import { defineEnvVars } from '@sveltejs/kit/env';

// empty or missing both mean "not set"
const optional = (value: string | undefined) => (value ? value : undefined);

export const variables = defineEnvVars({
	SLACK_BOT_TOKEN: {
		description:
			'bot token (xoxb-...) of the unenshittify slack app. without it, rsvps are still saved, and people get added to the channel once it is set',
		schema: optional
	},
	SLACK_CHANNEL_ID: {
		description: 'the channel people get added to after they rsvp. defaults to #unenshittify',
		schema: (value) => optional(value) ?? 'C0CLFFLE84B'
	},
	RSVP_DATA_DIR: {
		description: 'folder for rsvps.json. keep it outside the repo on the server',
		schema: (value) => optional(value) ?? '.data'
	}
});
