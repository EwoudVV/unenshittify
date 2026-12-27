/** Escapes &, < and > so user-supplied text can't add links, mentions or pings to mrkdwn. */
export function escapeMrkdwn(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export const TICKET_MESSAGES = {
	/**
	 * Posted in the `#unenshittify-help` thread right after a user posts a question.
	 */
	ticketOpened: (docsUrl: string) =>
		[
			'Yallo :wavey:',
			"We've logged your question and someone from the unenshittify team will jump in soon!",
			`In the meantime, check out <${docsUrl}|the docs> in case your answer is already there`
		].join('\n'),

	ticketOpenedFallbackText:
		"Yallo! We've logged your question and someone from the unenshittify team will jump in soon!",

	/**
	 * Posted in the `#unenshittify-help` thread when the creator or support staff resolves a ticket.
	 */
	ticketResolved: (resolverSlackId?: string | null) => {
		const who = resolverSlackId ? `<@${escapeMrkdwn(resolverSlackId)}>` : 'the support team';
		return `This ticket has been marked resolved by ${who}! if you run into anything else, feel free to post a new message in this channel`;
	},

	/**
	 * Posted in the `#unenshittify-help` thread when a ticket is reopened.
	 */
	ticketReopened: (actorSlackId?: string | null) => {
		const who = actorSlackId ? `<@${escapeMrkdwn(actorSlackId)}>` : 'the support team';
		return `:arrows_counterclockwise: ${who} reopened this ticket`;
	},

	/**
	 * Posted under a resolved ticket's card in `#unenshittify-tickets` when the team replied there,
	 * since the card is kept so their thread isn't lost.
	 */
	ticketsThreadResolved: (helpThreadUrl: string, resolverName?: string | null) => {
		const who = resolverName?.trim() ? ` by ${escapeMrkdwn(resolverName.trim())}` : '';
		return `:white_check_mark: Resolved${who}. Here's the help thread: <${helpThreadUrl}|open it>`;
	},

	/** only the staffer sees these, in the ticket thread in #unenshittify-tickets */
	filesNotRelayed:
		'files here only show for the team, so they werent sent to the help thread. post them there yourself',
	relayResolved:
		'this ticket is resolved, so your reply only shows here for the team. reopen it to answer them',
	relayFailed: 'that didnt make it to the help thread. try again, or reply there yourself',

	unauthorizedResolve:
		'Only the person who created this ticket or unenshittify support staff can mark it resolved.',
	unauthorizedReopen:
		'Only the person who created this ticket or unenshittify support staff can reopen this ticket.',
	unauthorizedTicketsChannelResolve:
		'Only team members with support or admin role can resolve tickets from #unenshittify-tickets.'
};
