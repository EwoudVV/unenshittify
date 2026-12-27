import { escapeMrkdwn } from '../tickets/messages.ts';

export { escapeMrkdwn };

export const PITCH_MESSAGES = {
	launcherHeader: 'Tier 4 Project Pitches',

	launcherBody: [
		'Thinking of building a *Tier 4* project (7.5 rolls/hr)? Pitch it here *before* you start working!',
		'Submit right inside Slack or use the website form (easier for hardware BOM tables). Wipey will post your pitch card here so the team can review it and chat with you in the thread.'
	].join('\n'),

	launcherFallbackText:
		'Submit a Tier 4 project pitch using the button on this message before starting work.',

	useSubmitButton:
		'Hey! Please use the pinned *Submit in Slack* or *Submit on Website* button at the top of this channel to submit your pitch so everything stays in the right format.',

	pitchReceived: [
		'Yallo :wavey:',
		"We've received your Tier 4 pitch and the unenshittify team will review it soon!",
		'You can start working on your project as soon as your pitch is approved.'
	].join('\n'),

	pitchReviewButtonsNote: '_The buttons below are for the review team — please ignore them._',

	pitchReceivedFallbackText:
		"Yallo! We've received your Tier 4 pitch and the unenshittify team will review it soon. You can start working on your project as soon as it's approved.",

	pitchApproved: (actorSlackId?: string | null) => {
		const who = actorSlackId ? `<@${escapeMrkdwn(actorSlackId)}>` : 'the pitch review team';
		return `:white_check_mark: Your pitch has been approved by ${who}! You can start working on your project now.`;
	},

	pitchRejected: (actorSlackId: string | null | undefined, reason: string) => {
		const who = actorSlackId ? `<@${escapeMrkdwn(actorSlackId)}>` : 'the pitch review team';
		return `:x: Your pitch was rejected by ${who}.\n*Reason:* ${escapeMrkdwn(reason)}`;
	},

	pitchReopened: (actorSlackId?: string | null) => {
		const who = actorSlackId ? `<@${escapeMrkdwn(actorSlackId)}>` : 'the pitch review team';
		return `:arrows_counterclockwise: ${who} moved this pitch back to pending review.`;
	},

	unauthorizedPitchAction:
		'Only team members with the pitch_reviewer or admin role can approve, reject, or update pitches.',

	missingRejectionReason: 'Please enter a reason before rejecting this pitch.'
};
