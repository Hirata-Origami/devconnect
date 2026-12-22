export interface DigestItem {
  actor: string | null;
  text: string;
  href: string;
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The daily email. Names and text come from people, so everything is escaped. */
export function digestEmail(name: string, items: DigestItem[], appUrl: string) {
  const line = (i: DigestItem) => `${i.actor ? `${i.actor} ` : ""}${i.text}`;
  const shown = items.slice(0, 15);
  const more = items.length - shown.length;
  const subject =
    items.length === 1
      ? line(items[0]!)
          .replace(/[\r\n]+/g, " ")
          .slice(0, 120)
      : `${items.length} updates on DevConnect`;
  const footer = `You get this once a day when there's something new. Turn it off in ${appUrl}/settings`;
  const text = [
    `Hi ${name},`,
    "",
    ...shown.map((i) => `- ${line(i)}\n  ${appUrl}${i.href}`),
    ...(more > 0 ? [`and ${more} more: ${appUrl}/notifications`] : []),
    "",
    footer,
  ].join("\n");
  const html = `<div style="font-family:system-ui,sans-serif;color:#1D2550;max-width:560px;margin:0 auto;padding:24px;line-height:1.5">
<p style="font-weight:800;font-size:20px">devconnect</p>
<p>Hi ${escapeHtml(name)},</p>
<ul style="padding-left:20px">${shown
    .map(
      (i) =>
        `<li style="margin:8px 0"><a href="${escapeHtml(appUrl + i.href)}" style="color:#1D2550">${escapeHtml(line(i))}</a></li>`,
    )
    .join("")}</ul>
${more > 0 ? `<p><a href="${escapeHtml(appUrl)}/notifications" style="color:#1D2550">and ${more} more</a></p>` : ""}
<p style="color:#4A5276;font-size:14px">You get this once a day when there&#39;s something new. <a href="${escapeHtml(appUrl)}/settings" style="color:#4A5276">Turn it off in settings</a>.</p>
</div>`;
  return { subject, text, html };
}
