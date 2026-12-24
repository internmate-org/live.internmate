import { customAlphabet } from "nanoid";

const alphabet = "23456789abcdefghjkmnpqrstuvwxyz";
export const newId = customAlphabet(alphabet + "ABCDEFGHJKMNPQRSTUVWXYZ", 24);
export const newMeetingCode = customAlphabet(alphabet, 9);
export const newIdentity = customAlphabet(alphabet, 16);
