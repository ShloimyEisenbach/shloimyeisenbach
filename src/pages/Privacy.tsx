import { PageHeader } from '@/components/Blocks'
import { useMeta } from '@/lib/meta'
import { useSite } from '@/lib/site'
import { validClarityId, validGaId } from '@/lib/thirdParty'

const SECTIONS: [string, string[]][] = [
  ['What gets counted', [
    'Which pages are opened, which tools are used, and actions like downloads, shares, video plays and link taps on this site.',
    'Your approximate location (country, region and city), worked out from your internet connection by Cloudflare at the moment of the visit.',
    'The kind of device and browser (for example “phone, Chrome on Android”) and the site that sent you here, such as Google or WhatsApp.',
  ]],
  ['What is never collected', [
    'Your name, email address or any account details. Visits are anonymous.',
    'Your IP address. It is used only for the location lookup and is never saved.',
    'Cookies or tracking across other websites. A random id lives in your browser tab only until you close it.',
    'Anything you type or add in the tools. They run entirely in your browser, and nothing you make is ever sent to the site unless you share it, save it or make an RSVP page.',
  ]],
  ['What you make in the tools', [
    'Your countdowns, lists and photos stay only in the browser tab you made them in, and are erased when you close it. Someone using the same device afterwards can’t see them.',
    'Tools you mark as favorites are remembered on this device, only as a list of tool names. Unmark them and they are gone. The site search also runs in your browser, and what you type there is never sent anywhere.',
    'An invitation you edit in Simcha Studio is kept on the device you made it on until you start over, so you don’t lose your work.',
    'When you share a countdown, invitation or card, the site makes a short link (like /s/abc1234) and saves what you shared and a preview picture of it, so the link looks right in WhatsApp and messages. Anyone with the link can open it. Uploaded photos are never included.',
  ]],
  ['Guest replies (RSVP)', [
    'When you reply to an RSVP page, your name, how many are coming, and the phone number and note you choose to add are stored for the hosts. Only they can see them.',
    'Your reply is also remembered on your own device, so you can change it later. “Reply for someone else” clears it.',
    'A scrambled code made from your connection is kept with the reply to stop spam. It can’t be turned back into your address by the hosts.',
    'When the hosts delete the page or their account, every reply is deleted with it.',
  ]],
  ['If you sign in', [
    'Signing in is optional. If you sign in, your name, email address and phone number (and your Google profile picture, if you use Google) are stored, together with anything you choose to save.',
    'Only you can see what you save. The site owner can’t see it either.',
    'While you’re signed in, the visits described above (pages, tools used, approximate city) are linked to your account, so the site owner can see your activity. They’re still never linked to anything you saved.',
    'Your sign-in lasts only until you close the tab, unless you choose “Keep me signed in on this device”.',
    'You can delete any saved item, or your whole account and everything in it, at any time from your account page.',
  ]],
  ['How long it is kept', ['Visit records are deleted automatically after 90 days. Only the site owner can see them.']],
  ['How to opt out', ['Turn on “Do Not Track” or Global Privacy Control in your browser and none of your visits are counted or recorded.']],
  ['Messages', ['If you send a message through the contact form, the name, email and message you enter are stored so they can be answered, and are never shared or sold.']],
]

export default function Privacy() {
  const s = useSite().bundle.settings
  useMeta('Privacy', 'What this site counts about visits, and what it never collects.')
  // Outside services the owner has switched on (Admin → Site settings → Analytics) are described here automatically
  const clarity = validClarityId(s.analytics?.clarity_id), ga = validGaId(s.analytics?.ga_id)
  const outside: string[] = []
  if (clarity) outside.push('Microsoft Clarity records how pages are used (scrolling, taps, clicks and mouse movement) and makes heatmaps, so the site owner can see where a page is confusing. What you type, and anything you make or add in the tools, is hidden from these recordings. Clarity uses cookies. Microsoft’s privacy statement: privacy.microsoft.com.')
  if (ga) outside.push('Google Analytics counts visits, pages viewed, approximate location, the kind of device and the site that sent you here. It uses cookies. Google’s privacy policy: policies.google.com/privacy.')
  if (outside.length) outside.push('Neither runs on account pages, and neither runs at all if you turn on Do Not Track or Global Privacy Control. They keep data under their own rules (Clarity keeps recordings for up to 30 days).')
  const sections: [string, string[]][] = SECTIONS.map(([h, items]) => [h, h !== 'What is never collected' || !outside.length ? items : items.map((t) =>
    t.startsWith('Cookies') ? 'Cookies or tracking from this site’s own visit counting. A random id lives in your browser tab only until you close it. (The outside services below use their own cookies.)'
    : t.startsWith('Anything you type') ? 'Anything you type or add in the tools. They run entirely in your browser, nothing you make is ever sent to the site unless you share it, save it or make an RSVP page, and it is hidden from session recordings.' : t)])
  if (outside.length) sections.splice(2, 0, ['Outside services', outside])
  return (
    <>
      <PageHeader title="Privacy" lede="This site counts visits to see what people find useful. It doesn’t know who you are." />
      <section className="wrap grid max-w-3xl gap-12 pb-24">
        {sections.map(([h, items]) => (
          <div key={h} className="border-t hairline pt-6">
            <h2 className="text-[clamp(1.3rem,2.2vw,1.7rem)] font-[600] tracking-[-0.03em]">{h}</h2>
            <ul className="mt-4 grid gap-3 text-[17px] leading-relaxed muted">{items.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        ))}
        {s.email_public && <p className="muted">Questions: <a className="underline" href={`mailto:${s.email_public}`}>{s.email_public}</a></p>}
      </section>
    </>
  )
}
