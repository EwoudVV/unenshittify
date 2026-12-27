import { escapeMrkdwn } from '../tickets/messages.ts';

export { escapeMrkdwn };

export const PITCH_MESSAGES = {
	launcherBody: [
		'Thinking of building a *Tier 4* project (7.5 rolls/hr)? :cat-hmm:',
		'Pitch it here *before* you start working! Submit right inside Slack or use the website form (easier for hardware BOM tables). Wipey will post your pitch card here so the team can review it and chat with you in the thread :yay:'
	].join('\n'),

	launcherThreadNote:
		'_Please keep all follow-ups and replies in threads so the channel stays clean!_ :3',

	launcherFallbackText:
		'Submit a Tier 4 project pitch using the button on this message before starting work.',

	useSubmitButton:
		'Hey! Please use the pinned *Submit in Slack* or *Submit on Website* button at the top of this channel to submit your pitch so everything stays in the right format.',

	pitchReceived: (slackUserId?: string | null) =>
		[
			slackUserId ? `Yallo <@${escapeMrkdwn(slackUserId)}> :wavey:` : 'Yallo :wavey:',
			"We've received your Tier 4 pitch and the unenshittify team will review it soon!",
			'You can start working on your project as soon as your pitch is approved.'
		].join('\n'),

	pitchPrivateReviewLink: (url: string) =>
		`<${url}|Show pitch> · _for the review team — please ignore this link._`,

	pitchUpdated: (actorSlackId: string, resubmitted: boolean) =>
		resubmitted
			? `:pencil2: <@${escapeMrkdwn(actorSlackId)}> updated this pitch and resubmitted it for review.`
			: `:pencil2: <@${escapeMrkdwn(actorSlackId)}> updated this pitch.`,

	pitchWithdrawn: (actorSlackId?: string | null) => {
		const who = actorSlackId ? `<@${escapeMrkdwn(actorSlackId)}>` : 'the maker';
		return `:no_entry_sign: *Withdrawn by ${who}*`;
	},

	unauthorizedPitchOwnerAction: 'Only the person who submitted this pitch can edit or delete it.',
	cannotEditApprovedPitch: 'Approved pitches cannot be edited.',
	cannotDeleteDecidedPitch: 'Only pending pitches can be deleted.',

	pitchReceivedFallbackText:
		"Yallo! We've received your Tier 4 pitch and the unenshittify team will review it soon. You can start working on your project as soon as it's approved.",

	pitchApproved: (
		actorSlackId?: string | null,
		options?: {
			projectName?: string | null;
			projectUrl?: string | null;
			upgraded?: boolean;
			needsSignIn?: boolean;
		}
	) => {
		const who = actorSlackId ? `<@${escapeMrkdwn(actorSlackId)}>` : 'the pitch review team';
		if (options?.upgraded && options?.projectName) {
			const link = options.projectUrl ? ` — <${options.projectUrl}|open project>` : '';
			return `:white_check_mark: Your Tier 4 upgrade pitch has been approved by ${who}! *${escapeMrkdwn(options.projectName)}* has been upgraded to Tier 4${link}.`;
		}
		if (options?.projectName) {
			const link = options.projectUrl ? ` — <${options.projectUrl}|open project>` : '';
			return `:white_check_mark: Your pitch has been approved by ${who}! Your Tier 4 project *${escapeMrkdwn(options.projectName)}* has been created${link} — you can start working on it now.`;
		}
		if (options?.projectUrl) {
			return `:white_check_mark: Your pitch has been approved by ${who}! <${options.projectUrl}|Open your Tier 4 project> to keep working on it.`;
		}
		if (options?.needsSignIn) {
			return `:white_check_mark: Your pitch has been approved by ${who}! You can start working on your project now.\n_Sign in on the website to create your Tier 4 project once you're ready._`;
		}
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

	cannotReviewOwnPitch: 'You cannot approve, reject, or reopen your own pitch.',

	missingRejectionReason: 'Please enter a reason before rejecting this pitch.'
};
