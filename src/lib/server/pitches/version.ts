import type { Pitch } from '@prisma/client';
import { createHash } from 'node:crypto';

/**
 * a short mark for what a reviewer was looking at: the pitch text and its status. buttons and
 * forms send it back, so nobody approves something that was edited or decided in the meantime
 */
export function pitchVersion(
	pitch: Pick<
		Pitch,
		| 'status'
		| 'projectName'
		| 'kind'
		| 'replacesWhat'
		| 'scopeSummary'
		| 'estimateAndPlan'
		| 'extraLinks'
		| 'originalText'
	>
): string {
	return createHash('sha256')
		.update(
			JSON.stringify([
				pitch.status,
				pitch.projectName,
				pitch.kind,
				pitch.replacesWhat,
				pitch.scopeSummary,
				pitch.estimateAndPlan,
				pitch.extraLinks,
				pitch.originalText
			])
		)
		.digest('hex')
		.slice(0, 16);
}
