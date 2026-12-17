/**
 * Enquiries Tab — "Let's chat" contact-form submissions from the homepage,
 * plus Snap PT call-sheet leads assigned to Levi (source = snap_call_sheet).
 */
import { useState } from "react";
import { Check, Copy, Instagram, Loader2, MessageSquare, UserPlus } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { smsLink, snapIntro } from "@shared/snapLead";
import { getAdminKey } from "@/lib/adminKey";

const CREAM = "#EAE6D2";
const muted = { color: "rgba(234,230,210,0.72)" };

const GOALS: Record<string, string> = {
  lose_weight: "Lose weight / tone up",
  build_muscle: "Build muscle",
  comp_prep: "Competition prep",
  strength: "Strength / powerlifting",
  general_fitness: "General fitness",
  other: "Other",
};

export { snapIntro } from "@shared/snapLead";

function CopyIntro({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}
      className="inline-flex items-center gap-2 mt-4 text-xs font-bold tracking-[0.12em] uppercase px-4 py-2 rounded-full"
      style={{ border: `1px solid ${CREAM}`, color: CREAM }}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
      {copied ? "Copied" : "Copy message"}
    </button>
  );
}

/** Everyone who asked (on /christmas) to hear when the app is on Android. Hidden while it's empty. */
function AndroidList() {
  const { data } = trpc.leads.androidList.useQuery();
  const [copied, setCopied] = useState(false);
  if (!data?.length) return null;
  const emails = data.map((r) => r.email).filter(Boolean).join(", ");
  return (
    <div className="rounded-2xl p-5 mb-5 flex flex-wrap items-center justify-between gap-3" style={{ border: "1px solid rgba(234,230,210,0.3)", color: CREAM }}>
      <p className="text-sm">
        <b>{data.length}</b> {data.length === 1 ? "person is" : "people are"} waiting for the Android app
      </p>
      <button
        type="button"
        onClick={() => navigator.clipboard.writeText(emails).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}
        className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.12em] uppercase px-4 py-2 rounded-full"
        style={{ border: `1px solid ${CREAM}`, color: CREAM }}
      >
        {copied ? <Check size={13} /> : <Copy size={13} />}
        {copied ? "Copied" : "Copy emails"}
      </button>
    </div>
  );
}

export default function EnquiriesTab() {
  return (
    <>
      <AndroidList />
      <Enquiries />
    </>
  );
}

function Enquiries() {
  const { data, isLoading, error } = trpc.leads.list.useQuery();

  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="animate-spin" size={28} style={{ color: CREAM }} /></div>;
  if (error) return <p className="text-sm py-10 text-center" style={muted}>Couldn't load enquiries: {error.message}</p>;
  if (!data?.length) {
    return (
      <p className="text-sm py-16 text-center max-w-md mx-auto" style={muted}>
        No enquiries yet. When someone sends the "Let's chat" form on the homepage it lands here, and you get a push notification.
      </p>
    );
  }

  return (
    <ul className="space-y-3">
      {data.map((lead) => {
        const insta = lead.contactMethod === "instagram";
        const handle = lead.phone.replace(/^@/, "");
        const intro = lead.source === "snap_call_sheet" ? snapIntro(lead.name) : null;
        const smsHref = smsLink(lead.phone, intro);
        // Snap leads: a contact card (name, mobile, email) that iPhone opens with "Create New Contact"
        const contactHref = `/api/leads/${lead.id}/contact.vcf?admin=${encodeURIComponent(getAdminKey() ?? "")}`;
        return (
          <li key={lead.id} className="rounded-2xl p-5" style={{ backgroundColor: "rgba(234,230,210,0.07)", border: "1px solid rgba(234,230,210,0.14)", color: CREAM }}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-black text-lg">{lead.name}</p>
                <p className="text-sm" style={muted}>
                  {lead.source === "snap_call_sheet" ? (
                    <span className="inline-block text-[10px] font-bold tracking-[0.12em] uppercase px-2 py-0.5 rounded-full" style={{ backgroundColor: CREAM, color: "#54412F" }}>
                      Snap lead
                    </span>
                  ) : (
                    GOALS[lead.goal] ?? lead.goal
                  )}
                </p>
              </div>
              <p className="text-xs" style={muted}>
                {new Date(lead.createdAt).toLocaleString("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Australia/Adelaide" })}
              </p>
            </div>
            {lead.message && <p className="text-sm mt-3 whitespace-pre-wrap">{lead.message}</p>}
            <div className="flex flex-wrap gap-2">
            <a
              href={insta ? `https://instagram.com/${handle}` : smsHref}
              target={insta ? "_blank" : undefined}
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 mt-4 text-xs font-bold tracking-[0.12em] uppercase px-4 py-2 rounded-full"
              style={{ backgroundColor: CREAM, color: "#54412F" }}
            >
              {insta ? <Instagram size={13} /> : <MessageSquare size={13} />}
              {insta ? `@${handle}` : intro ? `Text ${lead.phone}` : lead.phone}
            </a>
            {intro && (
              <a
                href={contactHref}
                className="inline-flex items-center gap-2 mt-4 text-xs font-bold tracking-[0.12em] uppercase px-4 py-2 rounded-full"
                style={{ border: `1px solid ${CREAM}`, color: CREAM }}
              >
                <UserPlus size={13} />
                Save contact
              </a>
            )}
            {intro && <CopyIntro text={intro} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
