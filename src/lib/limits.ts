/**
 * Room capacity ceiling.
 *
 * LiveKit Cloud's "Build" (free) plan caps concurrent participants at 100
 * across every project on the account, and it is a hard cap: the SFU refuses
 * the 101st connection instead of billing overage. So the app must never
 * promise a number the plan cannot serve.
 *
 * When the LiveKit project is upgraded to Ship (1,000 concurrent), raise
 * MAX_ROOM_PARTICIPANTS to 1000 and update the copy in src/app/page.tsx and
 * src/components/meeting/create-meeting-form.tsx.
 */
export const MAX_ROOM_PARTICIPANTS = 100;
export const MIN_ROOM_PARTICIPANTS = 2;
