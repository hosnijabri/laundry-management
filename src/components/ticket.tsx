// 80 mm receipt layout (spec §7.4). Pure markup: used by the print route and the post-save preview.
import { useLocale, useTranslations } from "next-intl";
import { firstName, fmtDate, fmtDateTime, money } from "@/lib/format";
import { fromMillimes } from "@/lib/rules";
import type { OrderView } from "@/lib/order-view";
import { Qr } from "@/components/qr";

/** Small line-art washing machine at the top of the receipt (black only, prints on thermal paper). */
function TicketLogo() {
  return (
    <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden style={{ display: "block", margin: "0 auto 1mm" }}>
      <rect x="6" y="4" width="28" height="32" rx="5" fill="none" stroke="#000" strokeWidth="2.4" />
      <line x1="6" y1="12" x2="34" y2="12" stroke="#000" strokeWidth="2" />
      <circle cx="11" cy="8" r="1.4" fill="#000" />
      <circle cx="20" cy="24" r="8" fill="none" stroke="#000" strokeWidth="2.4" />
      <path d="M14.5 25.5q2.75 -2.5 5.5 0t5.5 0" fill="none" stroke="#000" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** `trackUrl`: when given, the receipt carries a QR code to the customer's tracking page. `points`: loyalty balance, when loyalty is on. */
export function CustomerTicket({ o, trackUrl, points }: { o: OrderView; trackUrl?: string; points?: number }) {
  const t = useTranslations();
  const locale = useLocale();
  const counts = new Map<string, number>();
  o.items.forEach((i) => counts.set(i.name, (counts.get(i.name) ?? 0) + 1));
  return (
    <div className="ticket">
      <TicketLogo />
      <p className="t-center t-bold t-lg">{o.tenant.name}</p>
      {o.tenant.phone ? (
        <p className="t-center">
          {t("ticket.phone")} <bdi dir="ltr">{o.tenant.phone}</bdi>
        </p>
      ) : null}
      {o.tenant.address ? <p className="t-center t-sm">
          <bdi>{o.tenant.address}</bdi>
        </p> : null}
      <hr />
      <p className="t-center">{t("ticket.orderNumber")}</p>
      <p className="t-number">
        <bdi dir="ltr">{o.orderNumber}</bdi>
      </p>
      <p>
        {t("ticket.customer")}: {o.customer.name}
      </p>
      <p>
        {t("ticket.date")}: <bdi>{fmtDateTime(o.receivedAt, locale)}</bdi>
      </p>
      <p className="t-bold">
        {t("ticket.due")}: {fmtDate(o.dueAt, locale)}
        {o.express ? ` · ${t("common.express")}` : ""}
      </p>
      <hr />
      <p className="t-bold">{t("ticket.items", { count: o.items.length })}</p>
      <p>{[...counts.entries()].map(([n, c]) => `${c} × ${n}`).join(" · ")}</p>
      <hr />
      <table>
        <tbody>
          {o.deliveryM > 0 ? (
            <tr>
              <td>{t("ticket.delivery")}</td>
              <td className="t-end">
                <bdi dir="ltr">{money(fromMillimes(o.deliveryM))}</bdi>
              </td>
            </tr>
          ) : null}
          {o.packGarments > 0 ? (
            <tr>
              <td colSpan={2}>{t("ticket.fromPack", { count: o.packGarments })}</td>
            </tr>
          ) : null}
          {Number(o.discount) > 0 ? (
            <tr>
              <td>{t("ticket.discount")}</td>
              <td className="t-end">
                <bdi dir="ltr">{money(o.discount)}</bdi>
              </td>
            </tr>
          ) : null}
          <tr className="t-bold">
            <td>{t("ticket.total")}</td>
            <td className="t-end">
              <bdi dir="ltr">{money(o.total)}</bdi>
            </td>
          </tr>
          <tr>
            <td>{t("ticket.paid")}</td>
            <td className="t-end">
              <bdi dir="ltr">{money(o.paid)}</bdi>
            </td>
          </tr>
          <tr className="t-bold">
            <td>{t("ticket.balance")}</td>
            <td className="t-end">
              <bdi dir="ltr">{fromMillimes(o.balanceM)}</bdi>
            </td>
          </tr>
        </tbody>
      </table>
      <p className="t-sm">{t("common.currency")}</p>
      {points !== undefined ? <p className="t-center t-bold">{t("loyalty.ticket", { points })}</p> : null}
      <hr />
      {trackUrl ? (
        <div className="t-center" style={{ margin: "1mm 0 2mm" }}>
          <Qr value={trackUrl} label={t("ticket.scanToTrack")} className="t-qr" />
          <p className="t-sm t-bold">{t("ticket.scanToTrack")}</p>
        </div>
      ) : null}
      <p className="t-sm">{o.tenant.tracking}</p>
      <p className="t-sm">{o.tenant.policy}</p>
      {o.tenant.openingHours ? (
        <p className="t-sm">
          {t("ticket.hours")}: <bdi dir="ltr">{o.tenant.openingHours}</bdi>
        </p>
      ) : null}
    </div>
  );
}

/** One workshop slip per workshop, so items processed elsewhere (e.g. carpets) travel with their own slip. */
export function WorkshopTicket({ o }: { o: OrderView }) {
  const groups = new Map<string, OrderView["items"]>();
  for (const i of o.items) groups.set(i.workshopId, [...(groups.get(i.workshopId) ?? []), i]);
  return (
    <>
      {[...groups.values()].map((items) => (
        <WorkshopSlip key={items[0].workshopId} o={o} items={items} workshop={groups.size > 1 ? items[0].workshop : null} />
      ))}
    </>
  );
}

function WorkshopSlip({ o, items, workshop }: { o: OrderView; items: OrderView["items"]; workshop: string | null }) {
  const t = useTranslations();
  const locale = useLocale();
  const remarks = items.some((i) => i.conditions.length || i.note);
  return (
    <div className="ticket">
      <p className="t-center t-bold">{t("ticket.workshopCopy")}</p>
      {workshop ? <p className="t-center t-bold t-lg">{workshop}</p> : null}
      <p className="t-number">
        <bdi dir="ltr">{o.orderNumber}</bdi>
      </p>
      <p className="t-bold t-lg">
        {t("ticket.due")}: {fmtDate(o.dueAt, locale)}
        {o.express ? ` · ${t("common.express")}` : ""}
      </p>
      <p>
        {t("ticket.items", { count: items.length })} · {firstName(o.customer.name)}
      </p>
      <hr />
      {items.map((i) => (
        <div key={i.id} className="t-item">
          <p>
            <bdi dir="ltr" className="t-bold">
              {i.code}
            </bdi>{" "}
            {i.name}
            {i.colour ? ` · ${t(`colours.${i.colour}`)}` : ""}
          </p>
          <p className="t-sm">{i.serviceName}</p>
          {i.instructions.length ? <p className="t-bold">{i.instructions.map((x) => t(`instructions.${x}`)).join(" · ")}</p> : null}
          {i.conditions.length ? (
            <p>
              {t("ticket.remarks")}: {i.conditions.map((x) => t(`conditions.${x}`)).join(" · ")}
            </p>
          ) : null}
          {i.note ? <p>{i.note}</p> : null}
        </div>
      ))}
      <hr />
      {remarks ? (
        <>
          <p>{t("ticket.signature")}</p>
          <div className="t-sign" />
        </>
      ) : (
        <p>{t("ticket.noRemarks")}</p>
      )}
    </div>
  );
}
