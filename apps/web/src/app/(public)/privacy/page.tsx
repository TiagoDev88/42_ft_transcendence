import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage, type LegalSection } from "@/components/layout/legal-page";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy · JUNO",
  description: "What data JUNO keeps about you, why, who can see it, and how to delete it.",
};

const contact = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

// Every statement here must stay true to the code: if a feature changes what
// we store or who sees it, update this page and LEGAL_LAST_UPDATED.
const sections: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are",
    body: (
      <p>
        JUNO is a movie tracking website built by a team of five students as their final project at 42. It is a
        school project: it is free, has no ads, and does not sell or share your data with anyone. The team is
        responsible for your data. You can reach us at {contact}.
      </p>
    ),
  },
  {
    id: "data-we-keep",
    title: "The data we keep",
    body: (
      <>
        <p>We only keep what the features need:</p>
        <ul>
          <li>
            <strong>Account:</strong> your email address, your username, your display name and your password.
            The password is never stored as you type it: we keep only a salted hash (scrypt), which cannot be
            turned back into the password.
          </li>
          <li>
            <strong>Profile:</strong> your avatar, if you upload one, and your bio, if you write one.
          </li>
          <li>
            <strong>Your library:</strong> the movies in your four lists (To be watched, Watching, Watched,
            Dropped), the date you marked a movie as watched, and your ratings (1 to 5 stars).
          </li>
          <li>
            <strong>Friends and chat:</strong> your friend requests and friends, and the messages you send and
            receive.
          </li>
          <li>
            <strong>Notifications:</strong> what they are about (a friend request, a message, a friend&apos;s
            movie, a change to your account), who caused them and whether you read them.
          </li>
          <li>
            <strong>Sessions:</strong> each time you log in, a session with the date it expires, your IP address
            and your browser&apos;s user agent, so we can keep you logged in and end the session when you log out.
          </li>
          <li>
            <strong>API keys:</strong> if you create keys for the Public API, their name, the first characters
            (to recognise them) and when each was last used. The full key is shown to you once and we keep only a
            hash of it.
          </li>
        </ul>
        <p>
          While you are connected, the server also knows that you are online, to show it to your friends. This
          status is not stored: it ends when you close JUNO.
        </p>
        <p>
          To keep the service running we measure technical numbers, such as how many requests each part of the
          site answers, how long they take and how many fail. These numbers are not linked to your account.
        </p>
      </>
    ),
  },
  {
    id: "why",
    title: "Why we keep it",
    body: (
      <ul>
        <li>Your email and password let you log in. We do not send you newsletters or marketing emails.</li>
        <li>Your username, display name, avatar and bio let other users find you and recognise you.</li>
        <li>Your lists and ratings are the core of JUNO: tracking the movies you watch.</li>
        <li>Friends, messages and online status make the social features work.</li>
        <li>
          Sessions keep you logged in securely. Your IP address and user agent are saved with each session and deleted
          with it; we do not use them for anything else.
        </li>
      </ul>
    ),
  },
  {
    id: "who-sees-what",
    title: "Who can see your data",
    body: (
      <>
        <ul>
          <li>
            <strong>Any JUNO user</strong> can see your profile: username, display name, avatar, bio, your lists
            and your ratings. The average of all JUNO ratings for a movie is also shown on its page.
          </li>
          <li>
            <strong>Your friends</strong> also see when you are online and, live, when you add a movie to a list,
            mark it as watched or rate it. They also get a notification of it, which goes away when you remove the
            movie or the rating.
          </li>
          <li>
            <strong>Messages</strong> are visible only to you and the friend you are talking to.
          </li>
          <li>
            <strong>Nobody</strong> sees your email address, your password hash, your sessions or your API keys.
          </li>
        </ul>
        <p>
          Your data is stored in our database, on the server that runs JUNO. Messages are stored as written, without
          end-to-end encryption, so the team can technically read them. We only look at them to answer a report
          (see the Terms of Service).
        </p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    body: (
      <>
        <p>JUNO uses one cookie, the session cookie, set when you log in:</p>
        <ul>
          <li>It holds a random token that tells our server who you are. It contains no personal information.</li>
          <li>
            It cannot be read by scripts on the page (<code>httpOnly</code>), is only sent over HTTPS (
            <code>secure</code>) and is not sent with requests from other websites (<code>sameSite=lax</code>).
          </li>
          <li>It lasts 7 days and is renewed while you use JUNO. Logging out deletes it.</li>
        </ul>
        <p>
          There are no advertising, analytics or third-party tracking cookies. Because the session cookie is
          needed for logging in, there is no cookie banner.
        </p>
      </>
    ),
  },
  {
    id: "third-parties",
    title: "Other services we use",
    body: (
      <>
        <p>
          Movie information (titles, synopses, cast, genres) and images come from{" "}
          <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">
            The Movie Database (TMDB)
          </a>
          .
        </p>
        <ul>
          <li>
            When you search or open a movie, our server asks TMDB for its data. TMDB receives only the search
            words or the movie id, never who you are.
          </li>
          <li>
            Posters are loaded by your browser directly from TMDB&apos;s image servers, so TMDB sees your IP
            address and browser, as with any website. Their{" "}
            <a href="https://www.themoviedb.org/privacy-policy" target="_blank" rel="noopener noreferrer">
              privacy policy
            </a>{" "}
            applies to those requests.
          </li>
        </ul>
        <p>We use no other external service. Fonts are served by JUNO itself, not by Google.</p>
      </>
    ),
  },
  {
    id: "how-long",
    title: "How long we keep it",
    body: (
      <ul>
        <li>Your account, library, ratings, friends and messages: until you delete your account.</li>
        <li>Notifications: until you delete them or your account.</li>
        <li>Sessions: until you log out, or 7 days after your last visit.</li>
        <li>API keys: until you revoke them or delete your account.</li>
        <li>
          Movie information from TMDB is not personal data; we refresh our copy before it is 6 months old, as
          TMDB&apos;s terms ask.
        </li>
      </ul>
    ),
  },
  {
    id: "delete-account",
    title: "Your choices and deleting your account",
    body: (
      <>
        <ul>
          <li>
            <strong>Change</strong> your username, display name, avatar and bio in{" "}
            <Link href="/settings/profile">Settings → Edit profile</Link>.
          </li>
          <li>
            <strong>Change</strong> your password in Settings.
          </li>
          <li>
            <strong>Remove</strong> a movie from your lists or a rating at any time, and remove a friend.
          </li>
          <li>
            <strong>Revoke</strong> an API key in Settings → API keys. It stops working right away.
          </li>
          <li>
            <strong>Delete</strong> any of your notifications on the Notifications page.
          </li>
        </ul>
        <p>
          <strong>To delete your account</strong>, go to <Link href="/settings/profile">Settings → Edit profile</Link>
          , choose <strong>Delete account</strong> and confirm. This deletes, at once and for good: your account,
          profile and avatar, your sessions, your lists and ratings, your API keys, your friendships, your
          notifications, and the messages you sent and received (they also disappear from your friends&apos;
          conversations). It cannot be undone.
        </p>
        <p>
          For any other request about your data, such as a copy of it, write to {contact}. We answer within 30 days.
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "Age",
    body: <p>JUNO is for people aged 13 and over. If you are younger, please do not create an account.</p>,
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        If we change what we keep or who can see it, we update this page and its date at the top. Questions:{" "}
        {contact}.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={
        <p>
          What data JUNO keeps about you, why, who can see it, and how to delete it. In short: only what the features
          need, nothing is sold or shared, and you can delete everything from your settings.
        </p>
      }
      sections={sections}
    />
  );
}
