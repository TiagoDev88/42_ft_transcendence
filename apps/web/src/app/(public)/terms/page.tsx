import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage, type LegalSection } from "@/components/layout/legal-page";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of Service · JUNO",
  description: "The rules for using JUNO: your account, how to behave with other users, and what we do when rules are broken.",
};

const contact = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

const sections: LegalSection[] = [
  {
    id: "about",
    title: "About JUNO",
    body: (
      <p>
        JUNO lets you track the movies you watch in four lists, rate them, and follow what your friends watch. It is
        a free, non-commercial school project made by five students at 42. By creating an account you accept these
        terms and the <Link href="/privacy">Privacy Policy</Link>.
      </p>
    ),
  },
  {
    id: "account",
    title: "Your account",
    body: (
      <ul>
        <li>You must be 13 or older. One account per person.</li>
        <li>
          Choose a username that does not pretend to be someone else and is not offensive. Usernames are public.
        </li>
        <li>
          Keep your password and your API keys secret. You are responsible for what is done with your account and
          keys. If you think someone else used them, change your password and revoke the keys.
        </li>
        <li>You can delete your account at any time in Settings → Edit profile → Delete account.</li>
      </ul>
    ),
  },
  {
    id: "conduct",
    title: "How to behave in chat, the activity feed and profiles",
    body: (
      <>
        <p>
          JUNO is a place to talk about movies with friends. In messages, usernames, display names, bios and avatars,
          do not:
        </p>
        <ul>
          <li>harass, threaten, bully or insult anyone, or keep messaging someone who asked you to stop;</li>
          <li>
            post hate speech or attack people for their origin, religion, gender, sexual orientation, disability or
            any other part of who they are;
          </li>
          <li>post sexual content, violent content, or anything involving minors in a sexual way;</li>
          <li>share someone else&apos;s personal information without their consent;</li>
          <li>pretend to be another person, another user or the JUNO team;</li>
          <li>send spam, advertising, chain messages or links to malware or scams;</li>
          <li>post anything illegal, or content you do not have the right to share.</li>
        </ul>
        <p>Spoilers are allowed in private messages between friends. Please warn before you share one.</p>
      </>
    ),
  },
  {
    id: "fair-use",
    title: "Using the site and the API fairly",
    body: (
      <ul>
        <li>Do not try to access other users&apos; accounts or data, or parts of JUNO you are not allowed to use.</li>
        <li>
          Do not attack, overload or disrupt the service, and do not scrape it. The Developer API is the way to
          read your own data with your own tools, within its request limits.
        </li>
        <li>Do not create accounts automatically or use JUNO to collect data about other users.</li>
        <li>
          Movie data comes from TMDB. You may not copy it from JUNO in bulk or use it for commercial purposes or to
          train AI models.
        </li>
      </ul>
    ),
  },
  {
    id: "moderation",
    title: "Reporting and moderation",
    body: (
      <>
        <p>
          <strong>If someone bothers you</strong>, remove them from your friends: you stop seeing each
          other&apos;s activity and they can no longer send you messages. Then report them by writing to {contact}{" "}
          with their username and what happened.
        </p>
        <p>
          <strong>What we do.</strong> The team reads every report. To check it, we may read the messages or
          content that were reported. If the rules were broken, depending on how serious it is, we may:
        </p>
        <ul>
          <li>ask the user to change a username, bio or avatar;</li>
          <li>remove the content;</li>
          <li>suspend the account for a while;</li>
          <li>delete the account, without notice for serious cases such as threats or illegal content.</li>
        </ul>
        <p>If you think we made a mistake, write to us and we will look at it again.</p>
      </>
    ),
  },
  {
    id: "content",
    title: "Your content",
    body: (
      <p>
        What you write and upload (bio, avatar, messages, ratings) stays yours. You allow JUNO to store it and show it
        to the people each feature is for, as described in the <Link href="/privacy">Privacy Policy</Link>. When
        you delete something, or your account, it is deleted from JUNO.
      </p>
    ),
  },
  {
    id: "tmdb",
    title: "Movie data",
    body: (
      <>
        <p>
          Movie information and images are provided by{" "}
          <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">
            The Movie Database (TMDB)
          </a>
          . This product uses the TMDB API but is not endorsed, certified, or otherwise approved by TMDB.
        </p>
        <p>
          We show the data as TMDB provides it and cannot guarantee that it is complete or correct. Ratings and
          lists on JUNO are made by JUNO users.
        </p>
      </>
    ),
  },
  {
    id: "service",
    title: "The service as it is",
    body: (
      <ul>
        <li>
          JUNO is a student project. It is provided as it is, without any guarantee that it will always be
          available, fast or free of bugs.
        </li>
        <li>
          The service may stop after the project ends. If that happens, all data, including accounts, is deleted.
        </li>
        <li>
          As far as the law allows, the team is not responsible for losses caused by using JUNO, by content posted by
          other users, or by the service being unavailable.
        </li>
      </ul>
    ),
  },
  {
    id: "changes",
    title: "Changes to these terms",
    body: (
      <p>
        If we change these terms, we update this page and its date at the top. If you keep using JUNO after a change,
        you accept the new terms. Questions: {contact}.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro={
        <p>
          The rules for using JUNO: your account, how to behave with other users, and what we do when the rules are
          broken. Please read them before you create an account.
        </p>
      }
      sections={sections}
    />
  );
}
