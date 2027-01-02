import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { PageTop } from "@/components/site/page-top";
import { Parts } from "@/components/site/parts";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = { title: "Privacy", description: "What Keepmarble stores, who sees it, and how to remove it." };
const parts = [
  ["What we keep", "Your email address, your notes and pictures, your topics, and the questions and answers in your threads. If you tell us your name, we use it to greet you. We count how many AI answers and web lookups you use each day."],
  ["Private notes", "A note marked private stays between you and our database. It is never sent to an AI provider, used in a web search or shown on a shared page. If you make a note private later, answers that used it are cleared."],
  ["AI answers", "When you ask a question, the few passages that match it are sent to an AI provider, Groq or Cloudflare, to write the answer. Sorting notes and searching by meaning happen inside our own database service."],
  ["Web lookups", "Only when you choose “Continue on the web”. The words you approve go to a search service, Tavily. Your notes do not."],
  ["Links you save", "Our server visits the page once to read its title and summary, so that site sees our server and not you. We do not visit links in private notes."],
  ["Shared topics", "Anyone with the link can read the notes that were in the topic when you made it, as they are now. You can stop sharing at any time, and every link ends after 30 days at most."],
  ["Reminders and notifications", "If you turn on notifications, they travel through the service your browser uses, run by Google, Mozilla, Microsoft or Apple. They are encrypted, so that service cannot read them. A private note’s reminder says only “You have a reminder”. We keep the browser’s address for as long as you leave them on."],
  ["The desktop app", "If you connect a computer, it keeps a copy of your pinned notes, the notes with a reminder in the next 30 days, and one topic if you choose it. Private ones are included and stay covered until you press them. The copy is not encrypted. We keep the computer’s name and when it was last seen. Disconnecting it in Settings stops its access at once, and its copy goes the next time it is online."],
  ["Cookies and tracking", "One set of cookies keeps you signed in. There are no ads, no trackers and no analytics from other companies."],
  ["Taking or removing your data", "In Settings you can save all your notes, or delete your account. A note stays in the bin for 7 days, then it is deleted from our live database. Deleting your account removes your notes, pictures, threads and links from our live database at once."],
] as const;

export default function Page() {
  return (
    <>
      <SiteHeader at="/privacy" />
      <main>
        <PageTop title="Privacy, in plain words" look="private">What we store, who can see it, and how to take it away.</PageTop>
        <div className="site-wide py-16 md:py-28"><Parts parts={parts} /></div>
      </main>
      <Footer />
    </>
  );
}
