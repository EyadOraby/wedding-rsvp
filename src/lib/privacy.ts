import { createHash } from "node:crypto";
import { PRIVACY_VERSION } from "./privacy-version";

export { PRIVACY_VERSION };

type Section = { heading: string; text: string };

/**
 * The privacy notice hosts and guests accept. To change it, edit the text and
 * bump PRIVACY_VERSION in privacy-version.ts: every consent keeps the version
 * and a hash of the exact words that were shown.
 */
export const PRIVACY_NOTICE: {
  title: string;
  intro: string;
  sections: Section[];
} = {
  title: "Privacy notice",
  intro:
    "RSVP Studio lets hosts build event pages and collect replies. This notice explains what is kept, why, who sees it and what you can ask for.",
  sections: [
    {
      heading: "What we keep",
      text: "For hosts: name, email and a password hash. For guests: the name, email, reply, guest count, answers to the host's questions (for example food needs) and any message you send.",
    },
    {
      heading: "Why",
      text: "To run the event: the host sees the replies, plans seating and food, and can email you about the event. Your data is not sold or used for advertising.",
    },
    {
      heading: "Who sees it",
      text: "Only the event's host, signed in to their account. Our hosting, database and email providers process it on our behalf.",
    },
    {
      heading: "How it is protected",
      text: "Encrypted connections and storage, passwords stored only as hashes, a log of who viewed, exported or changed replies, and encrypted backups.",
    },
    {
      heading: "Visits and errors",
      text: "To keep the site working we count how many times pages are opened and replies are sent each day, with no cookies and nothing about who you are; browsers that ask not to be tracked are not counted. When something breaks, we keep the error message and the page it happened on, with emails, numbers and tokens removed.",
    },
    {
      heading: "How long",
      text: "Until the host deletes the event or their account, which removes its replies with it.",
    },
    {
      heading: "Your rights",
      text: "Guests can change their reply with their private link, or ask the host to delete it. Hosts can delete any reply, event or their whole account from the dashboard.",
    },
  ],
};

/** sha256 of the exact notice text, so a consent always points at the words shown. */
export function privacyNoticeHash(): string {
  return createHash("sha256")
    .update(JSON.stringify({ v: PRIVACY_VERSION, n: PRIVACY_NOTICE }))
    .digest("hex");
}

/** True when the request accepted the current notice. */
export function acceptsCurrentNotice(input: unknown): boolean {
  return input === PRIVACY_VERSION;
}

/** What is stored with the reply or account. */
export function consentFields(now = new Date()) {
  return {
    consentVersion: PRIVACY_VERSION,
    consentAt: now,
    consentHash: privacyNoticeHash(),
  };
}

export const CONSENT_REQUIRED = "Please accept the privacy notice to continue";
